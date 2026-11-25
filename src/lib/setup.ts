import "server-only";

import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";

/** Gibt es noch kein einziges Konto? Nur dann ist die Ersteinrichtung möglich. */
export async function needsSetup(): Promise<boolean> {
  await ensureSchema();
  const [row] = await getDb().select({ n: sql<number>`count(*)` }).from(schema.users);
  return Number(row?.n ?? 0) === 0;
}
