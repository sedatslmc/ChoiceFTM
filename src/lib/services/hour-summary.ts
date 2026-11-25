import { progressPercent } from "@/lib/utils";

export type HourSummary = {
  targetMinutes: number;
  /** Durch Anwesenheit bestätigte + manuell korrigierte Minuten */
  completedMinutes: number;
  /** Gesamtumfang der angemeldeten bzw. zugeordneten Module */
  plannedMinutes: number;
  openMinutes: number;
  surplusMinutes: number;
  percent: number;
};

type ByKind = { kind: string; minutes: number }[];

/** Reine Berechnung ohne Datenbank – dadurch einfach testbar. */
export function computeHourSummary(input: {
  targetHours: number;
  supportCountsToTarget: boolean;
  attendedByKind: ByKind;
  adjustmentMinutes: number;
  plannedByKind: ByKind;
}): HourSummary {
  const counts = (kind: string) => kind !== "SUPPORT" || input.supportCountsToTarget;
  const sum = (rows: ByKind) => rows.filter((r) => counts(r.kind)).reduce((acc, r) => acc + Number(r.minutes), 0);

  const targetMinutes = input.targetHours * 60;
  const completedMinutes = sum(input.attendedByKind) + input.adjustmentMinutes;
  return {
    targetMinutes,
    completedMinutes,
    plannedMinutes: sum(input.plannedByKind),
    openMinutes: Math.max(0, targetMinutes - completedMinutes),
    surplusMinutes: Math.max(0, completedMinutes - targetMinutes),
    percent: progressPercent(completedMinutes, targetMinutes),
  };
}
