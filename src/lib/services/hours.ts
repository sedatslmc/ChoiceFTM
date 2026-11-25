import "server-only";

import { db } from "@/lib/db";
import { progressPercent } from "@/lib/utils";

export type HourSummary = {
  targetMinutes: number;
  /** Durch Anwesenheit bestätigte + manuell korrigierte Minuten */
  completedMinutes: number;
  /** Gesamtumfang der zugeordneten bzw. angemeldeten Module */
  plannedMinutes: number;
  openMinutes: number;
  surplusMinutes: number;
  percent: number;
};

/**
 * Stundenübersicht eines Schülers für ein Schuljahr (Kapitel 6).
 * Grundlage in Phase 1; Ampel und Detailauswertung folgen in Phase 4.
 */
export async function getStudentHourSummary(studentId: string, schoolYearId: string): Promise<HourSummary> {
  const [year, override, attendance, adjustments, enrollments] = await Promise.all([
    db.schoolYear.findUniqueOrThrow({
      where: { id: schoolYearId },
      select: { defaultTargetHours: true, supportCountsToTarget: true },
    }),
    db.studentHourTarget.findUnique({ where: { studentId_schoolYearId: { studentId, schoolYearId } } }),
    db.attendance.findMany({
      where: { studentId, module: { schoolYearId } },
      select: { creditedMinutes: true, module: { select: { kind: true } } },
    }),
    db.hourAdjustment.aggregate({ where: { studentId, schoolYearId }, _sum: { minutes: true } }),
    db.enrollment.findMany({
      where: { studentId, status: { in: ["REGISTERED", "ASSIGNED"] }, module: { schoolYearId } },
      select: { module: { select: { totalMinutes: true, kind: true } } },
    }),
  ]);

  const counts = (kind: string) => kind !== "SUPPORT" || year.supportCountsToTarget;
  const targetMinutes = (override?.targetHours ?? year.defaultTargetHours) * 60;
  const completedMinutes =
    attendance.filter((a) => counts(a.module.kind)).reduce((sum, a) => sum + a.creditedMinutes, 0) +
    (adjustments._sum.minutes ?? 0);
  const plannedMinutes = enrollments
    .filter((e) => counts(e.module.kind))
    .reduce((sum, e) => sum + e.module.totalMinutes, 0);

  return {
    targetMinutes,
    completedMinutes,
    plannedMinutes,
    openMinutes: Math.max(0, targetMinutes - completedMinutes),
    surplusMinutes: Math.max(0, completedMinutes - targetMinutes),
    percent: progressPercent(completedMinutes, targetMinutes),
  };
}

export async function getActiveSchoolYear() {
  return db.schoolYear.findFirst({ where: { status: "ACTIVE" }, orderBy: { startDate: "desc" } });
}
