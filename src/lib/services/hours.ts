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

export type StudentHourRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  className: string | null;
} & HourSummary;

/**
 * Stundenübersicht aller aktiven Schüler eines Schuljahres mit wenigen
 * gruppierten Abfragen (statt einer Abfrage je Schüler).
 */
export async function listStudentHours(
  year: { id: string; defaultTargetHours: number; supportCountsToTarget: boolean },
  filter: { q?: string; className?: string } = {},
): Promise<StudentHourRow[]> {
  const db = getDb();
  const { users: u, studentProfiles: sp, attendances: a, modules: m, enrollments: e, hourAdjustments: h, studentHourTargets: t } = schema;
  const pattern = filter.q ? `%${filter.q.replace(/[%_]/g, "")}%` : undefined;

  const [students, targets, attended, adjusted, planned] = await Promise.all([
    db
      .select({ id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, className: sp.className })
      .from(u)
      .leftJoin(sp, eq(sp.userId, u.id))
      .where(
        and(
          eq(u.role, "STUDENT"),
          sql`${u.status} <> 'INACTIVE'`,
          filter.className ? eq(sp.className, filter.className) : undefined,
          pattern
            ? sql`(${u.firstName} like ${pattern} or ${u.lastName} like ${pattern} or ${u.email} like ${pattern} or ${u.firstName} || ' ' || ${u.lastName} like ${pattern})`
            : undefined,
        ),
      )
      .orderBy(sp.className, u.lastName, u.firstName),
    db.select({ studentId: t.studentId, hours: t.targetHours }).from(t).where(eq(t.schoolYearId, year.id)),
    db
      .select({ studentId: a.studentId, kind: m.kind, minutes: sql<number>`coalesce(sum(${a.creditedMinutes}), 0)` })
      .from(a)
      .innerJoin(m, eq(a.moduleId, m.id))
      .where(eq(m.schoolYearId, year.id))
      .groupBy(a.studentId, m.kind),
    db
      .select({ studentId: h.studentId, minutes: sql<number>`coalesce(sum(${h.minutes}), 0)` })
      .from(h)
      .where(eq(h.schoolYearId, year.id))
      .groupBy(h.studentId),
    db
      .select({ studentId: e.studentId, kind: m.kind, minutes: sql<number>`coalesce(sum(${m.totalMinutes}), 0)` })
      .from(e)
      .innerJoin(m, eq(e.moduleId, m.id))
      .where(and(eq(m.schoolYearId, year.id), inArray(e.status, ["REGISTERED", "ASSIGNED"])))
      .groupBy(e.studentId, m.kind),
  ]);

  const group = <T extends { studentId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.studentId, [...(map.get(r.studentId) ?? []), r]);
    return map;
  };
  const targetBy = new Map(targets.map((x) => [x.studentId, x.hours]));
  const adjustedBy = new Map(adjusted.map((x) => [x.studentId, Number(x.minutes)]));
  const attendedBy = group(attended);
  const plannedBy = group(planned);

  return students.map((s) => ({
    ...s,
    ...computeHourSummary({
      targetHours: targetBy.get(s.id) ?? year.defaultTargetHours,
      supportCountsToTarget: year.supportCountsToTarget,
      attendedByKind: attendedBy.get(s.id) ?? [],
      adjustmentMinutes: adjustedBy.get(s.id) ?? 0,
      plannedByKind: plannedBy.get(s.id) ?? [],
    }),
  }));
}
