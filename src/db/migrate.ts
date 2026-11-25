import "server-only";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { MIGRATIONS } from "./migrations.generated";

/**
 * Wendet ausstehende Migrationen beim ersten Aufruf eines Workers selbst an.
 *
 * Dadurch braucht ein Deployment über Cloudflare Workers Builds (Git-Anbindung)
 * keinen eigenen API-Token mit D1-Rechten. Verwendet dieselbe Tabelle
 * `d1_migrations` wie `wrangler d1 migrations apply`, beide Wege sind also
 * miteinander verträglich.
 *
 * Pro Worker-Instanz wird höchstens einmal geprüft (eine Abfrage).
 */
let pending: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  pending ??= run().catch((error) => {
    pending = null; // beim nächsten Request erneut versuchen
    throw error;
  });
  return pending;
}

const BREAKPOINT = "--> statement-breakpoint";

async function run() {
  let db: D1Database;
  try {
    db = getCloudflareContext().env.DB;
  } catch {
    return; // außerhalb eines Requests (z. B. Build)
  }
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)",
    )
    .run();
  const applied = new Set((await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>()).results.map((r) => r.name));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.name)) continue;
    const statements = migration.sql
      .split(BREAKPOINT)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => db.prepare(s));
    try {
      // Ein Batch läuft in D1 als Transaktion: Migration und Eintrag gelingen gemeinsam oder gar nicht.
      await db.batch([...statements, db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(migration.name)]);
      console.log(`Migration angewendet: ${migration.name}`);
    } catch (error) {
      // Eine parallele Instanz war schneller? Dann ist alles in Ordnung.
      const row = await db.prepare("SELECT 1 AS ok FROM d1_migrations WHERE name = ?").bind(migration.name).first();
      if (!row) throw error;
    }
  }
}
