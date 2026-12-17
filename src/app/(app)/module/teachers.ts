import { and, asc, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { listName } from "@/lib/utils";

/** Lehrpersonen und Administratoren, die ein Modul verantworten können. */
export async function teacherOptions() {
  const rows = await (await getDb())
    .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName, shortCode: schema.users.shortCode })
    .from(schema.users)
    .where(and(ne(schema.users.role, "STUDENT"), eq(schema.users.active, true)))
    .orderBy(asc(schema.users.lastName), asc(schema.users.shortCode));
  return rows.map((r) => ({ id: r.id, name: listName(r) }));
}
