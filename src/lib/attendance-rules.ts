/**
 * Regeln für Anwesenheit und Ampelsystem (Kapitel 4B und 6 der Spezifikation),
 * ohne Datenbankzugriff, damit sie einfach testbar sind.
 */

export type AttendanceStatus = "PRESENT" | "ABSENT" | "EXCUSED";
export type TrafficLight = "GREEN" | "YELLOW" | "RED" | "GREY";

/** Anrechenbare Minuten eines Termins: nur bei Anwesenheit die volle Termindauer. */
export function creditedMinutes(status: AttendanceStatus, durationMinutes: number): number {
  return status === "PRESENT" ? durationMinutes : 0;
}

export type AttendanceCounts = { present: number; absent: number; excused: number };

/**
 * Teilnahmequote in Prozent. Entschuldigte Fehlzeiten zählen weder für noch
 * gegen die Quote; ohne bewertbare Termine gibt es keine Quote (null).
 */
export function attendanceQuota(c: AttendanceCounts): number | null {
  const counted = c.present + c.absent;
  if (counted === 0) return null;
  return Math.round((c.present / counted) * 100);
}

/**
 * Ampel nach den Grenzwerten des Schuljahres. Grau, solange zu wenige Termine
 * erfasst sind, um eine aussagekräftige Bewertung abzugeben.
 */
export function trafficLight(
  c: AttendanceCounts,
  limits: { greenMin: number; yellowMin: number; minSessions: number },
): TrafficLight {
  const quota = attendanceQuota(c);
  if (quota === null || c.present + c.absent + c.excused < limits.minSessions) return "GREY";
  if (quota >= limits.greenMin) return "GREEN";
  if (quota >= limits.yellowMin) return "YELLOW";
  return "RED";
}

export function countStatuses(statuses: readonly string[]): AttendanceCounts {
  const c = { present: 0, absent: 0, excused: 0 };
  for (const s of statuses) {
    if (s === "PRESENT") c.present++;
    else if (s === "ABSENT") c.absent++;
    else if (s === "EXCUSED") c.excused++;
  }
  return c;
}
