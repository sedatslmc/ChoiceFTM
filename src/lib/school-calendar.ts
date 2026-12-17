/**
 * Schulkalender Vorarlberg: Ferien, schulfreie Feiertage und weitere schulfreie Tage der Schule
 * (z. B. schulautonome Tage, von der Administration beim Schuljahr eingetragen). Module laufen
 * standardmäßig ein ganzes Semester, jede Woche am gleichen Tag, ohne diese Tage.
 *
 * Quelle: Ferientermine des Bildungsministeriums (bmb.gv.at, „Schulferien in Österreich im Schuljahr
 * 2026/2027“) und Schulzeitgesetz. Die Regeln unten ergeben genau diese Termine; geprüft für 2025/26 und 2026/27.
 * Ändert das Ministerium etwas, hier anpassen (Tests in tests/school-calendar.test.ts).
 *
 * Regeln für Vorarlberg:
 *  - Schulbeginn: 2. Montag im September; Sommerferien ab dem Samstag 9 Wochen vor dem nächsten Schulbeginn
 *  - 1. Semester bis zum Freitag vor den Semesterferien, 2. Semester ab dem Montag danach
 *  - Herbstferien 27.–31. Oktober, Weihnachtsferien 24. Dezember bis 6. Jänner
 *  - Semesterferien: 2. Februarwoche; fällt der Faschingsdienstag hinein, die 3. Woche
 *  - Osterferien: Samstag vor Palmsonntag bis Ostermontag, Pfingstferien: Samstag vor Pfingsten bis Pfingstmontag
 *  - Feiertage: 26.10., 1. und 2.11., 8.12., 19.3. (Hl. Josef, Landespatron), 1.5., Christi Himmelfahrt, Fronleichnam
 */
import { addDays } from "./time";

export type FreeDay = { day: string; label: string };

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Ostersonntag (gregorianisch, anonymer Algorithmus) */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(y, month, day);
}

function range(from: string, to: string, label: string): FreeDay[] {
  const out: FreeDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ day: d, label });
  return out;
}

/** Wochentag 0 = Montag … 6 = Sonntag */
export function weekdayOf(day: string): number {
  return (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** Montag, an dem die Semesterferien beginnen: 2. Februarwoche, mit Faschingsdienstag darin eine Woche später. */
function semesterBreakMonday(y: number): string {
  let monday = ymd(y, 2, 8);
  while (weekdayOf(monday) !== 0) monday = addDays(monday, 1);
  const fasching = addDays(easter(y), -47);
  return fasching >= monday && fasching <= addDays(monday, 5) ? addDays(monday, 7) : monday;
}

/** Schulbeginn in Vorarlberg: 2. Montag im September */
function schoolStart(y: number): string {
  let d = ymd(y, 9, 8);
  while (weekdayOf(d) !== 0) d = addDays(d, 1);
  return d;
}

/**
 * Offizielle Eckdaten eines Schuljahres in Vorarlberg (`firstYear` = Jahr des Schulbeginns):
 * Schulbeginn, Ende 1. Semester, Beginn 2. Semester, letzter Schultag.
 */
export function officialSchoolYear(firstYear: number): { start: string; sem1End: string; sem2Start: string; end: string } {
  const breakMonday = semesterBreakMonday(firstYear + 1);
  // Sommerferien beginnen am Samstag 9 Wochen vor dem nächsten Schulbeginn
  const summer = addDays(schoolStart(firstYear + 1), -65);
  return { start: schoolStart(firstYear), sem1End: addDays(breakMonday, -3), sem2Start: addDays(breakMonday, 7), end: addDays(summer, -1) };
}

/** Jahr des Schulbeginns zu einem Tag im Schuljahr (ab August zählt das neue Schuljahr). */
export function schoolYearOf(day: string): number {
  const y = Number(day.slice(0, 4));
  return Number(day.slice(5, 7)) >= 8 ? y : y - 1;
}

/** Schulfreie Tage in Vorarlberg, die in einem Kalenderjahr beginnen (Weihnachtsferien reichen ins nächste). */
function vorarlbergYear(y: number): FreeDay[] {
  const e = easter(y);
  const semMonday = semesterBreakMonday(y);
  return [
    ...range(semMonday, addDays(semMonday, 5), "Semesterferien"),
    { day: ymd(y, 3, 19), label: "Hl. Josef (Landespatron)" },
    ...range(addDays(e, -8), addDays(e, 1), "Osterferien"),
    { day: ymd(y, 5, 1), label: "Staatsfeiertag" },
    { day: addDays(e, 39), label: "Christi Himmelfahrt" },
    ...range(addDays(e, 48), addDays(e, 50), "Pfingstferien"),
    { day: addDays(e, 60), label: "Fronleichnam" },
    { day: ymd(y, 10, 26), label: "Nationalfeiertag" },
    ...range(ymd(y, 10, 27), ymd(y, 10, 31), "Herbstferien"),
    { day: ymd(y, 11, 1), label: "Allerheiligen" },
    { day: ymd(y, 11, 2), label: "Allerseelen" },
    { day: ymd(y, 12, 8), label: "Mariä Empfängnis" },
    ...range(ymd(y, 12, 24), ymd(y + 1, 1, 6), "Weihnachtsferien"),
  ];
}

/**
 * Weitere schulfreie Tage aus dem Schuljahr, eine Zeile pro Tag oder Zeitraum, optional mit Name:
 * "30.11.2026 Schulautonom" oder "2026-11-30 - 2026-12-01 Skitage". Ungültiges landet in `invalid`.
 */
export function parseFreeDays(input: string | null | undefined): { days: FreeDay[]; invalid: string[] } {
  const days: FreeDay[] = [];
  const invalid: string[] = [];
  const DATE = String.raw`(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})`;
  const re = new RegExp(String.raw`^${DATE}(?:\s*(?:-|–|bis)\s*${DATE})?\s*(.*)$`);
  const toIso = (s: string) => {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
    const iso = m ? ymd(Number(m[3]), Number(m[2]), Number(m[1])) : s;
    return Number.isNaN(Date.parse(iso)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso ? null : iso;
  };
  for (const raw of (input ?? "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = re.exec(line);
    const from = m && toIso(m[1]!);
    const to = m && (m[2] ? toIso(m[2]) : from);
    if (!m || !from || !to || to < from || addDays(from, 60) < to) {
      invalid.push(line);
      continue;
    }
    days.push(...range(from, to, m[3]?.trim() || "Schulfrei"));
  }
  return { days, invalid };
}

/** Alle schulfreien Tage (Vorarlberg + eigene) zwischen `from` und `to`, je Tag der erste Grund. */
export function freeDays(from: string, to: string, extra?: string | null): Map<string, string> {
  const out = new Map<string, string>();
  const y1 = Number(from.slice(0, 4)) - 1;
  const y2 = Number(to.slice(0, 4));
  const all = [...parseFreeDays(extra).days];
  for (let y = y1; y <= y2; y++) all.push(...vorarlbergYear(y));
  for (const f of all) if (f.day >= from && f.day <= to && !out.has(f.day)) out.set(f.day, f.label);
  return out;
}

export type SchoolYearDates = { startDate: string; endDate: string; semester2Start: string | null; freeDays?: string | null };

/** Erster und letzter Schultag eines Semesters, laut Bildungsministerium (Vorarlberg). */
export function semesterBounds(year: { startDate: string }, semester: 1 | 2): { from: string; to: string } {
  const o = officialSchoolYear(schoolYearOf(year.startDate));
  return semester === 1 ? { from: o.start, to: o.sem1End } : { from: o.sem2Start, to: o.end };
}

/**
 * Alle Termine eines Semesters an einem Wochentag (ab `notBefore`, z. B. heute), ohne Ferien
 * und Feiertage. `skipped` nennt die ausgelassenen Tage mit Grund.
 */
export function semesterDates(
  bounds: { from: string; to: string },
  weekday: number,
  extra?: string | null,
  notBefore?: string,
): { dates: string[]; skipped: FreeDay[] } {
  const start = notBefore && notBefore > bounds.from ? notBefore : bounds.from;
  const free = freeDays(start, bounds.to, extra);
  const dates: string[] = [];
  const skipped: FreeDay[] = [];
  let d = start;
  while (weekdayOf(d) !== weekday) d = addDays(d, 1);
  for (; d <= bounds.to; d = addDays(d, 7)) {
    const why = free.get(d);
    if (why) skipped.push({ day: d, label: why });
    else dates.push(d);
  }
  return { dates, skipped };
}

/** "Herbstferien, Weihnachtsferien (2 Tage)" – kurze Zusammenfassung der ausgelassenen Tage. */
export function skippedSummary(skipped: FreeDay[]): string {
  const counts = new Map<string, number>();
  for (const s of skipped) counts.set(s.label, (counts.get(s.label) ?? 0) + 1);
  return [...counts].map(([label, n]) => (n > 1 ? `${label} (${n}×)` : label)).join(", ");
}
