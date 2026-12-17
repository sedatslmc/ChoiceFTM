/**
 * Stundenplan: Rechenhilfen für die Wochenansicht (ohne Datenbank, daher gut testbar).
 *
 * Termine werden als Blöcke in ein Raster Mo–Fr (Sa/So nur bei Bedarf) gelegt. Überschneiden
 * sich Termine an einem Tag, teilen sie sich die Spaltenbreite nebeneinander.
 */
import { addDays, utcToZoned } from "./time";
import { PERIODS } from "./periods";

/** Montag der Woche, in der `day` (JJJJ-MM-TT) liegt. */
export function mondayOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = Montag
  return addDays(day, -weekday);
}

/** Wahlmodule finden normalerweise am Freitag statt: nächster Freitag ab `today` (heute, falls Freitag). */
export function nextFriday(today: string): string {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = Montag, 4 = Freitag
  return addDays(today, (4 - weekday + 7) % 7);
}

/** Welche Woche zeigt der Stundenplan ohne Auswahl? Am Wochenende schon die kommende. */
export function defaultWeek(today: string): string {
  const monday = mondayOf(today);
  return today >= addDays(monday, 5) ? addDays(monday, 7) : monday;
}

/** ?woche=JJJJ-MM-TT → Montag dieser Woche (ungültig/leer → Standardwoche). */
export function weekFromParam(param: string | undefined, today: string): string {
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(Date.parse(param))) return mondayOf(param);
  return defaultWeek(today);
}

/** Kalenderwoche nach ISO 8601 (für die Überschrift „KW 51“). */
export function isoWeek(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - weekday + 3); // Donnerstag derselben Woche
  const jan1 = Date.UTC(date.getUTCFullYear(), 0, 1);
  return 1 + Math.floor((date.getTime() - jan1) / 86400000 / 7);
}

export type TimetableInput = { id: string; startsAt: number; durationMinutes: number };

/** Ein Block im Raster: Tag (0 = Montag), Minuten ab Mitternacht, Spalte bei Überschneidungen. */
export type Placed<T> = T & { dayIndex: number; day: string; startMin: number; endMin: number; col: number; cols: number };

/**
 * Legt Termine auf die Tage der Woche ab `monday` und verteilt überlappende Termine auf
 * Spalten (Gruppen von Terminen, die sich direkt oder über andere überschneiden, teilen sich
 * gemeinsam die Breite).
 */
export function placeSessions<T extends TimetableInput>(monday: string, sessions: readonly T[]): Placed<T>[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const placed: Placed<T>[] = [];
  for (const s of sessions) {
    const start = utcToZoned(new Date(s.startsAt));
    const dayIndex = days.indexOf(start.day);
    if (dayIndex < 0) continue;
    const [hh, mm] = start.time.split(":").map(Number) as [number, number];
    const startMin = hh * 60 + mm;
    // Über Mitternacht hinaus wird am Tagesende abgeschnitten.
    const endMin = Math.min(24 * 60, startMin + Math.max(s.durationMinutes, 15));
    placed.push({ ...s, dayIndex, day: start.day, startMin, endMin, col: 0, cols: 1 });
  }

  for (let d = 0; d < 7; d++) {
    const items = placed.filter((p) => p.dayIndex === d).sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
    let group: Placed<T>[] = [];
    let colEnds: number[] = [];
    let groupEnd = -1;
    const closeGroup = () => {
      for (const g of group) g.cols = colEnds.length;
      group = [];
      colEnds = [];
    };
    for (const item of items) {
      if (item.startMin >= groupEnd) closeGroup();
      let col = colEnds.findIndex((end) => end <= item.startMin);
      if (col < 0) col = colEnds.push(0) - 1;
      colEnds[col] = item.endMin;
      item.col = col;
      group.push(item);
      groupEnd = Math.max(groupEnd, item.endMin);
    }
    closeGroup();
  }
  return placed.sort((a, b) => a.dayIndex - b.dayIndex || a.startMin - b.startMin);
}

/**
 * Sichtbarer Zeitraum in Minuten: der Schultag von der 1. bis zur 11. Stunde (07:55–17:25),
 * erweitert auf volle Stunden, falls ein Termin (z. B. ein externes Modul) davor oder danach liegt.
 */
export function hourRange(placed: readonly { startMin: number; endMin: number }[]): { from: number; to: number } {
  let from = toMinutes(PERIODS[0]!.from);
  let to = toMinutes(PERIODS.at(-1)!.to);
  for (const p of placed) {
    if (p.startMin < from) from = Math.floor(p.startMin / 60) * 60;
    if (p.endMin > to) to = Math.ceil(p.endMin / 60) * 60;
  }
  return { from, to };
}

export const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Wochenende nur anzeigen, wenn dort Termine liegen. */
export function visibleDays(placed: readonly { dayIndex: number }[]): number {
  if (placed.some((p) => p.dayIndex === 6)) return 7;
  if (placed.some((p) => p.dayIndex === 5)) return 6;
  return 5;
}

