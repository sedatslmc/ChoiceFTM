import "server-only";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { computeHourSummary, type HourSummary } from "./hour-summary";

export type { HourSummary };

/**
 * Stundenübersicht eines Schülers für ein Schuljahr (Kapitel 6 der Spezifikation).
 * Grundlage in Phase 1; Ampel und Detailauswertung folgen in Phase 4.
 */
export async function getStudentHourSummary(studentId: string, schoolYearId: string): Promise<HourSummary | null> {
  const db = getDb();
  const { attendances: a, modules: m, enrollments: e, hourAdjustments: h, studentHourTargets: t } = schema;

  const [year, override, attended, adjusted, planned] = await Promise.all([
    db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, schoolYearId) }),
    db.query.studentHourTargets.findFirst({ where: and(eq(t.studentId, studentId), eq(t.schoolYearId, schoolYearId)) }),
    db
      .select({ kind: m.kind, minutes: sql<number>`coalesce(sum(${a.creditedMinutes}), 0)` })
      .from(a)
      .innerJoin(m, eq(a.moduleId, m.id))
      .where(and(eq(a.studentId, studentId), eq(m.schoolYearId, schoolYearId)))
      .groupBy(m.kind),
    db
      .select({ minutes: sql<number>`coalesce(sum(${h.minutes}), 0)` })
      .from(h)
      .where(and(eq(h.studentId, studentId), eq(h.schoolYearId, schoolYearId))),
    db
      .select({ kind: m.kind, minutes: sql<number>`coalesce(sum(${m.totalMinutes}), 0)` })
      .from(e)
      .innerJoin(m, eq(e.moduleId, m.id))
      .where(and(eq(e.studentId, studentId), eq(m.schoolYearId, schoolYearId), inArray(e.status, ["REGISTERED", "ASSIGNED"])))
      .groupBy(m.kind),
  ]);
  if (!year) return null;

  return computeHourSummary({
    targetHours: override?.targetHours ?? year.defaultTargetHours,
    supportCountsToTarget: year.supportCountsToTarget,
    attendedByKind: attended,
    adjustmentMinutes: adjusted[0]?.minutes ?? 0,
    plannedByKind: planned,
  });
}

export async function getActiveSchoolYear() {
  return getDb().query.schoolYears.findFirst({
    where: eq(schema.schoolYears.status, "ACTIVE"),
    orderBy: desc(schema.schoolYears.startDate),
  });
}
