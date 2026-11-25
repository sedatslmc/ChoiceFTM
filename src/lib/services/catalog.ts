import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import { seatCounts } from "./enrollments";

/** Module eines Schuljahres, die Schüler sehen (offen oder geschlossen), mit eigener Anmeldung. */
export async function listCatalog(schoolYearId: string, studentId: string, moduleId?: string) {
  const db = getDb();
  const m = schema.modules;
  const s = schema.moduleSessions;
  const rows = await db
    .select({
      id: m.id,
      number: m.number,
      title: m.title,
      description: m.description,
      kind: m.kind,
      block: m.block,
      status: m.status,
      scheduleType: m.scheduleType,
      startDate: m.startDate,
      endDate: m.endDate,
      defaultStartTime: m.defaultStartTime,
      minutesPerSession: m.minutesPerSession,
      totalMinutes: m.totalMinutes,
      location: m.location,
      max: m.maxParticipants,
      costCents: m.costCents,
      categoryId: m.categoryId,
      categoryName: schema.moduleCategories.name,
      categoryColor: schema.moduleCategories.color,
      providerName: schema.providers.name,
      sessionCount: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0)`,
      myStatus: sql<string | null>`(select ${schema.enrollments.status} from ${schema.enrollments} where ${schema.enrollments.moduleId} = ${col(m.id)} and ${schema.enrollments.studentId} = ${studentId})`,
    })
    .from(m)
    .leftJoin(schema.moduleCategories, eq(schema.moduleCategories.id, m.categoryId))
    .leftJoin(schema.providers, eq(schema.providers.id, m.providerId))
    .where(and(eq(m.schoolYearId, schoolYearId), inArray(m.status, ["OPEN", "CLOSED"]), moduleId ? eq(m.id, moduleId) : undefined))
    .orderBy(asc(m.title));

  const ids = rows.map((r) => r.id);
  const [counts, supervisors] = await Promise.all([
    seatCounts(ids),
    ids.length
      ? db
          .select({ moduleId: schema.moduleSupervisors.moduleId, isLead: schema.moduleSupervisors.isLead, firstName: schema.users.firstName, lastName: schema.users.lastName })
          .from(schema.moduleSupervisors)
          .innerJoin(schema.users, eq(schema.users.id, schema.moduleSupervisors.userId))
          .where(inArray(schema.moduleSupervisors.moduleId, ids))
      : Promise.resolve([]),
  ]);
  return rows.map((r) => {
    const c = counts.get(r.id)!;
    return {
      ...r,
      myStatus: r.myStatus as "REGISTERED" | "ASSIGNED" | "WAITLISTED" | "NOT_ASSIGNED" | "WITHDRAWN" | null,
      assigned: c.assigned,
      free: Math.max(0, r.max - c.assigned),
      supervisors: supervisors
        .filter((x) => x.moduleId === r.id)
        .sort((a, b) => Number(b.isLead) - Number(a.isLead))
        .map((x) => `${x.firstName} ${x.lastName}`),
    };
  });
}

export type CatalogModule = Awaited<ReturnType<typeof listCatalog>>[number];
