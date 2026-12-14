import "server-only";

import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";

/** Frische Installation: noch kein Benutzer angelegt → Ersteinrichtung. */
export async function needsSetup(): Promise<boolean> {
  await ensureSchema();
  const row = await (await getDb()).select({ id: schema.users.id }).from(schema.users).limit(1);
  return row.length === 0;
}
