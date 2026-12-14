import "server-only";

import { getD1 } from "./index";
import { MIGRATIONS } from "./migrations.generated";

/**
 * Wendet ausstehende Migrationen beim ersten Aufruf eines Workers selbst an.
 *
 * Dadurch braucht ein Deployment über Cloudflare Workers Builds (Git-Anbindung)
 * keinen eigenen API-Token mit D1-Rechten. Verwendet dieselbe Tabelle
 * `d1_migrations` wie `wrangler d1 migrations apply`, beide Wege sind also
 * miteinander verträglich.
 *
 * Pro Worker-Instanz und Datenbank (echte Daten bzw. Testumgebung des
 * Gastzugangs) wird höchstens einmal geprüft (eine Abfrage).
 */
const pending = new Map<string, Promise<void>>();

export async function ensureSchema(): Promise<void> {
  let target: Awaited<ReturnType<typeof getD1>>;
  try {
    target = await getD1();
  } catch {
    return; // außerhalb eines Requests (z. B. Build)
  }
  return migrateDatabase(target.db, target.key);
}

/** Migrationen auf eine bestimmte D1-Datenbank anwenden (einmal pro Instanz). */
export function migrateDatabase(db: D1Database, key: string): Promise<void> {
  let p = pending.get(key);
  if (!p) {
    p = run(db).catch((error) => {
      pending.delete(key); // beim nächsten Request erneut versuchen
      throw error;
    });
    pending.set(key, p);
  }
  return p;
}

const BREAKPOINT = "--> statement-breakpoint";

async function run(db: D1Database) {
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
