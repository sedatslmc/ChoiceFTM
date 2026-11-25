import { addDays, addMonths, zonedToUtc } from "@/lib/time";

export type ScheduleType = "ONCE" | "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "CUSTOM";

export const SCHEDULE_LABELS: Record<ScheduleType, string> = {
  ONCE: "Einmalig",
  WEEKLY: "Wöchentlich",
  BIWEEKLY: "Alle zwei Wochen",
  MONTHLY: "Monatlich",
  CUSTOM: "Individuelle Termine",
};

/** Obergrenze, damit ein Tippfehler im Enddatum keine tausenden Termine erzeugt. */
export const MAX_GENERATED_SESSIONS = 60;

export type GeneratedSession = { day: string; startsAt: Date; endsAt: Date; durationMinutes: number };

/**
 * Erzeugt die Termine eines Moduls aus seinem Terminmodell.
 * - ONCE: genau ein Termin am Startdatum
 * - WEEKLY / BIWEEKLY / MONTHLY: ab Startdatum bis einschließlich Enddatum
 * - CUSTOM: keine automatischen Termine (werden einzeln angelegt)
 */
export function generateSessions(input: {
  scheduleType: ScheduleType;
  startDate: string;
  endDate?: string | null;
  startTime: string;
  minutesPerSession: number;
}): GeneratedSession[] {
  const { scheduleType, startDate, startTime, minutesPerSession } = input;
  if (scheduleType === "CUSTOM") return [];

  const days: string[] = [];
  if (scheduleType === "ONCE" || !input.endDate) {
    days.push(startDate);
  } else {
    let day = startDate;
    for (let i = 0; day <= input.endDate && days.length < MAX_GENERATED_SESSIONS; i++) {
      days.push(day);
      day =
        scheduleType === "WEEKLY"
          ? addDays(startDate, 7 * (i + 1))
          : scheduleType === "BIWEEKLY"
            ? addDays(startDate, 14 * (i + 1))
            : addMonths(startDate, i + 1);
    }
  }

  return days.map((day) => {
    const startsAt = zonedToUtc(day, startTime);
    return { day, startsAt, endsAt: new Date(startsAt.getTime() + minutesPerSession * 60000), durationMinutes: minutesPerSession };
  });
}

/** Gesamtumfang eines Moduls = Summe der nicht abgesagten Termine. */
export function totalMinutesOf(sessions: { durationMinutes: number; cancelled?: boolean }[]): number {
  return sessions.filter((s) => !s.cancelled).reduce((sum, s) => sum + s.durationMinutes, 0);
}
