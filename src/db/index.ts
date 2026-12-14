import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import { GUEST_COOKIE } from "@/lib/guest-cookie";
import * as schema from "./schema";

/**
 * Gastzugang (QR-Code in der Präsentation): Wer das Gast-Cookie hat, arbeitet
 * ausschließlich in der getrennten Testdatenbank DEMO_DB. Die echte Datenbank DB
 * ist für Gäste dadurch technisch unerreichbar.
 */
export const isGuestRequest = cache(async (): Promise<boolean> => {
  try {
    return (await cookies()).has(GUEST_COOKIE);
  } catch {
    return false; // außerhalb einer Anfrage (Build, Skripte)
  }
});

/** D1-Datenbank der aktuellen Anfrage: echte Daten oder (für Gäste) die Testumgebung. */
export const getD1 = cache(async (): Promise<{ db: D1Database; key: "main" | "demo" }> => {
  const env = getCloudflareContext().env;
  if (await isGuestRequest()) {
    // Nie auf die echte Datenbank ausweichen.
    if (!env.DEMO_DB) throw new Error("Die Testumgebung (DEMO_DB) ist nicht eingerichtet.");
    return { db: env.DEMO_DB, key: "demo" };
  }
  return { db: env.DB, key: "main" };
});

/** Drizzle-Client für die D1-Datenbank der aktuellen Anfrage. */
export const getDb = cache(async () => drizzle((await getD1()).db, { schema }));

/** Drizzle-Client für die Testumgebung (für den Administrator, der den Gastzugang verwaltet). */
export function getDemoDb() {
  const d1 = getCloudflareContext().env.DEMO_DB;
  if (!d1) throw new Error("Die Testumgebung (DEMO_DB) ist nicht eingerichtet.");
  return { d1, db: drizzle(d1, { schema }) };
}

export type Database = Awaited<ReturnType<typeof getDb>>;
export { schema };
