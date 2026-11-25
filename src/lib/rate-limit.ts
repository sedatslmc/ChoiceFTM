import "server-only";

import { eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";

/**
 * Begrenzung fehlgeschlagener Versuche (Login, Passwort-Links) in D1.
 * Worker-Instanzen teilen keinen Arbeitsspeicher, daher liegt der Zähler in
 * der Datenbank. Schlüssel werden gehasht gespeichert.
 */
async function hashKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkRateLimit(key: string, limit: number): Promise<boolean> {
  await ensureSchema();
  const row = await getDb().query.rateLimits.findFirst({ where: eq(schema.rateLimits.key, await hashKey(key)) });
  if (!row || row.resetAt < Date.now()) return true;
  return row.count < limit;
}

export async function registerAttempt(key: string, windowMs: number): Promise<void> {
  const now = Date.now();
  const r = schema.rateLimits;
  const db = getDb();
  await db.batch([
    db
      .insert(r)
      .values({ key: await hashKey(key), count: 1, resetAt: now + windowMs })
      .onConflictDoUpdate({
        target: r.key,
        set: {
          count: sql`case when ${r.resetAt} < ${now} then 1 else ${r.count} + 1 end`,
          resetAt: sql`case when ${r.resetAt} < ${now} then ${now + windowMs} else ${r.resetAt} end`,
        },
      }),
    // Abgelaufene Einträge nebenbei aufräumen
    db.delete(r).where(lt(r.resetAt, now - 86_400_000)),
  ]);
}

export async function resetAttempts(key: string): Promise<void> {
  await getDb().delete(schema.rateLimits).where(eq(schema.rateLimits.key, await hashKey(key)));
}
