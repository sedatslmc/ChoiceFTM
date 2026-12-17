/**
 * Wann findet ein Modul statt? Aus den Terminen abgeleitet: Wochentag(e), Uhrzeit bzw.
 * Schulstunden, nächster Termin. Für die Darstellung auf der Modulseite und der Übersicht
 * (ohne Datenbank, daher gut testbar).
 */
import { PERIODS, periodLabel, periodsOf } from "./periods";
import { addDays, utcToZoned } from "./time";

export const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const WEEKDAY_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export type RhythmSession = { startsAt: number; durationMinutes: number };

export type Rhythm = {
  /** Wochentage der (kommenden) Termine, 0 = Montag */
  weekdays: number[];
  /** Häufigste Uhrzeit, z. B. 09:50–14:00 */
  time: string;
  endTime: string;
  /** Schulstunden, falls die Uhrzeit genau passt ("3.–7. Stunde") */
  periods: { first: number; last: number } | null;
  /** Nächster Termin (ms) oder null, wenn alle vorbei sind */
  next: number | null;
  /** Anzahl Termine (gesamt / noch offen) */
  total: number;
  upcoming: number;
};

function weekdayOf(day: string): number {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
}

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  const t = h * 60 + m + minutes;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function rhythmOf(sessions: RhythmSession[], now: number): Rhythm | null {
  if (!sessions.length) return null;
  const sorted = [...sessions].sort((a, b) => a.startsAt - b.startsAt);
  const future = sorted.filter((s) => s.startsAt + s.durationMinutes * 60000 > now);
  const basis = future.length ? future : sorted;
  const slots = basis.map((s) => {
    const { day, time } = utcToZoned(new Date(s.startsAt));
    return { weekday: weekdayOf(day), time, endTime: addMinutes(time, s.durationMinutes) };
  });
  // häufigste Uhrzeit
  const counts = new Map<string, number>();
  for (const s of slots) counts.set(`${s.time}-${s.endTime}`, (counts.get(`${s.time}-${s.endTime}`) ?? 0) + 1);
  const [time, endTime] = [...counts].sort((a, b) => b[1] - a[1])[0]![0].split("-") as [string, string];
  return {
    weekdays: [...new Set(slots.map((s) => s.weekday))].sort(),
    time,
    endTime,
    periods: periodsOf(time, endTime),
    next: future[0]?.startsAt ?? null,
    total: sessions.length,
    upcoming: future.length,
  };
}

/** "jeden Freitag", "dienstags und freitags", "am Freitag" (einmalig) */
export function weekdayText(r: Rhythm): string {
  if (r.total === 1) return `am ${WEEKDAY_LONG[r.weekdays[0]!]}`;
  if (r.weekdays.length === 1) return `jeden ${WEEKDAY_LONG[r.weekdays[0]!]}`;
  const names = r.weekdays.map((d) => `${WEEKDAY_LONG[d]!.toLowerCase()}s`);
  return `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;
}

/** "3.–7. Stunde · 09:50–14:00" bzw. nur die Uhrzeit bei eigener Zeit */
export function timeText(r: { time: string; endTime: string; periods: { first: number; last: number } | null }): string {
  return r.periods ? `${periodLabel(r.periods.first, r.periods.last)} · ${r.time}–${r.endTime}` : `${r.time}–${r.endTime} Uhr`;
}

/** Welche Schulstunden überdeckt eine (auch eigene) Uhrzeit? Für die Leiste mit den 11 Stunden. */
export function coveredPeriods(time: string, endTime: string): { first: number; last: number } | null {
  const hit = PERIODS.filter((p) => p.from < endTime && time < p.to);
  return hit.length ? { first: hit[0]!.n, last: hit.at(-1)!.n } : null;
}

/** Module finden normalerweise am Dienstag oder Freitag statt: der nächste davon ab `today` (heute eingeschlossen). */
export function nextModuleDay(today: string): string {
  const weekday = weekdayOf(today); // 0 = Montag, 1 = Dienstag, 4 = Freitag
  return addDays(today, Math.min((1 - weekday + 7) % 7, (4 - weekday + 7) % 7));
}
