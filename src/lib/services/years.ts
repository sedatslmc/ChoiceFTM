import "server-only";

import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** Alle Schuljahre (neueste zuerst) und das ausgewählte: per Parameter, sonst das aktive. */
export async function pickSchoolYear(requested?: string) {
  const years = await getDb().select().from(schema.schoolYears).orderBy(desc(schema.schoolYears.startDate));
  const year = years.find((y) => y.id === requested) ?? years.find((y) => y.status === "ACTIVE") ?? years[0];
  return { years, year };
}
