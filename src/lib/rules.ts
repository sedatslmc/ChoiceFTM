/**
 * Alle Rechenregeln von ChoiceFTM an einer Stelle, ohne Datenbankzugriff
 * (dadurch einfach zu testen, siehe tests/rules.test.ts).
 *
 *   Absolvierte Stunden = Summe der Termine, bei denen der Schüler anwesend war
 *   Offene Stunden      = Stundenziel − absolvierte Stunden (nie unter 0)
 *   Anwesenheitsquote   = besuchte Stunden ÷ stattgefundene Modulstunden × 100
 *   Ampel               = grün ab 80 %, gelb ab 60 %, rot darunter, neutral ohne Termin
 *   Erfolgreich         = Modul abgeschlossen und Quote ≥ 80 %
 *   Anmeldung           = jederzeit, außer die Lehrperson setzt einen Zeitraum
 *   Termindauer         = Uhrzeit "bis" − Uhrzeit "von" (gespeichert in Minuten)
 *   Stundenziel         = nur die Jahressumme zählt, kein Wochenpensum (Mehrstunden zählen automatisch mit)
 *   Anmeldelimit        = höchstens N mehrtägige Module gleichzeitig selbst buchen (eintägige Kurse frei)
 *   Überschneidung      = Selbstanmeldung gesperrt, wenn Termine mit einem gebuchten Modul kollidieren
 *
 * "Stattgefunden" heißt: Für den Termin ist die Anwesenheit des Schülers erfasst.
 */
import { addDays, zonedToUtc } from "./time";
import { officialSchoolYear, schoolYearOf } from "./school-calendar";
import type { Schedule } from "@/db/schema";

export const GREEN_FROM = 80;
export const YELLOW_FROM = 60;
export const SUCCESS_QUOTA = GREEN_FROM;

export type Light = "green" | "yellow" | "red" | "neutral";

/**
 * Was die Farbe bedeutet, kurz für Filter und Legenden, z. B. "unter 60 %".
 * In der Oberfläche steht nur die Farbe plus dieser Bereich, keine Farbnamen und nicht das Wort "Ampel".
 */
export const LIGHT_RANGES: Record<Light, string> = {
  green: `ab ${GREEN_FROM} %`,
  yellow: `${YELLOW_FROM}–${GREEN_FROM - 1} %`,
  red: `unter ${YELLOW_FROM} %`,
  neutral: "noch kein Termin",
};

/** Bedeutung der Farbe in Worten, z. B. "Anwesenheitsquote unter 60 %". */
export function lightDescription(l: Light): string {
  return l === "neutral" ? "Noch kein Termin erfasst, daher keine Anwesenheitsquote" : `Anwesenheitsquote ${LIGHT_RANGES[l]}`;
}

/** Anzahl Schüler in einem Bereich, z. B. "18 Schüler ab 80 % anwesend". */
export function lightCount(l: Light, n: number): string {
  return `${n} Schüler ${LIGHT_RANGES[l]} anwesend`;
}

/** Anwesenheitsquote in Prozent (ganzzahlig) oder null, solange kein Termin stattgefunden hat. */
export function quota(presentMinutes: number, heldMinutes: number): number | null {
  if (heldMinutes <= 0) return null;
  return Math.round((presentMinutes / heldMinutes) * 100);
}

export function trafficLight(q: number | null): Light {
  if (q === null) return "neutral";
  if (q >= GREEN_FROM) return "green";
  if (q >= YELLOW_FROM) return "yellow";
  return "red";
}

/**
 * Eine „Stunde“ im Stundenziel ist eine Unterrichtsstunde (Schulstunde) mit 50 Minuten, keine 60-Minuten-Stunde:
 * 1 Einheit Soziales + 4 Einheiten Fachspezifisch pro Woche ergeben in rund 35 Schulwochen die 175 Stunden.
 */
export const LESSON_MINUTES = 50;

/** Stundenziel (in Unterrichtsstunden) → Minuten. */
export function targetMinutes(targetHours: number): number {
  return targetHours * LESSON_MINUTES;
}

/**
 * Angerechnete Minuten eines Termins: auf ganze Unterrichtsstunden gerundet, mindestens eine. So zählt „8.–9. Stunde“
 * (14:00–15:50, mit 10 Minuten Pause) genau 2 Stunden und nicht 2,2.
 */
export function creditedMinutes(durationMinutes: number): number {
  if (durationMinutes <= 0) return 0;
  return Math.max(1, Math.round(durationMinutes / LESSON_MINUTES)) * LESSON_MINUTES;
}

/** Dasselbe in SQL für eine Spalte mit der Termindauer in Minuten (z. B. "s.duration_minutes"). */
export function creditedMinutesSql(column: string): string {
  return `(CAST(max(1, round(${column} * 1.0 / ${LESSON_MINUTES})) AS INTEGER) * ${LESSON_MINUTES})`;
}

/** Offene Minuten bis zum Stundenziel (Ziel in Unterrichtsstunden). */
export function openMinutes(targetHours: number, completedMinutes: number): number {
  return Math.max(0, targetMinutes(targetHours) - completedMinutes);
}

/** Ein Modul ist abgeschlossen, wenn sein letzter Termin begonnen hat. */
export function moduleFinished(lastSessionStart: number | null, now = Date.now()): boolean {
  return lastSessionStart !== null && lastSessionStart <= now;
}

export function isSuccessful(q: number | null, finished: boolean): boolean {
  return finished && q !== null && q >= SUCCESS_QUOTA;
}

/** Schüler sind zu wenig zugeteilt, wenn ihre gebuchten Modulstunden das Ziel nicht erreichen. */
export function insufficientlyAssigned(plannedMinutes: number, targetHours: number): boolean {
  return plannedMinutes < targetMinutes(targetHours);
}

// Semester ──────────────────────────────────────────────────────────────────

export type Semester = 1 | 2;

/**
 * Beginn des 2. Semesters: von der Administration eingestellt, sonst laut Bildungsministerium
 * (Montag nach den Semesterferien in Vorarlberg, siehe src/lib/school-calendar.ts).
 */
export function semester2Start(year: { startDate: string; endDate: string; semester2Start: string | null }): string {
  if (year.semester2Start) return year.semester2Start;
  const official = officialSchoolYear(schoolYearOf(year.startDate)).sem2Start;
  if (official > year.startDate && official < year.endDate) return official;
  const a = Date.parse(year.startDate);
  const b = Date.parse(year.endDate);
  return new Date(a + Math.round((b - a) / 2 / 86400000) * 86400000).toISOString().slice(0, 10);
}

/**
 * Für welches Semester wird gerade angemeldet? Ab 4 Wochen vor dem 2. Semester bieten die
 * Lehrpersonen die Module neu an und die Schüler melden sich wieder an: dann zählt schon das 2. Semester.
 */
export function enrollmentSemester(today: string, year: { startDate: string; endDate: string; semester2Start: string | null }): Semester {
  return today >= addDays(semester2Start(year), -28) ? 2 : 1;
}

/** Läuft ein Modul (Beginn–Ende) im angegebenen Semester? Ganzjährige Module zählen für beide. */
export function runsInSemester(
  m: { startDate: string; endDate: string },
  semester: Semester,
  year: { startDate: string; endDate: string; semester2Start: string | null },
): boolean {
  const s2 = semester2Start(year);
  return semester === 1 ? m.startDate < s2 : m.endDate >= s2;
}

/** Semester eines Moduls (nach seinem Beginn) bzw. eines Tages. */
export function semesterOf(day: string, year: { startDate: string; endDate: string; semester2Start: string | null }): Semester {
  return day >= semester2Start(year) ? 2 : 1;
}

/**
 * Modulnummern, wie sie angezeigt werden: je Semester ab 1, lückenlos in der Reihenfolge, in der die
 * Module angelegt wurden (`number` ist die interne, fortlaufende Nummer). Schlüssel ist die Modul-Id.
 */
export function semesterNumbers(
  modules: { id: string; number: number; startDate: string }[],
  year: { startDate: string; endDate: string; semester2Start: string | null },
): Map<string, { semester: Semester; number: number }> {
  const next = { 1: 1, 2: 1 };
  const out = new Map<string, { semester: Semester; number: number }>();
  for (const m of [...modules].sort((a, b) => a.number - b.number)) {
    const semester = semesterOf(m.startDate, year);
    out.set(m.id, { semester, number: next[semester]++ });
  }
  return out;
}

// Anmeldung ───────────────────────────────────────────────────────────────────

/**
 * Anmeldung zu einem Modul:
 *  - Jedes Modul hat einen Anmeldezeitraum, üblicherweise 1–2 Wochen vor dem Beginn
 *    (Vorschlag: defaultRegistrationWindow). Ältere Module ohne Zeitraum: jederzeit, bis das Modul vorbei ist.
 *  - Nach dem Anmeldezeitraum ist eine Nachmeldung in freie Plätze möglich, bis LATE_ENROLL_DAYS_BEFORE Tage
 *    vor dem ersten Termin (niemand soll einen Termin verpassen). Danach ist die Anmeldung zu.
 *  - Bis zum Ende des Anmeldezeitraums (mindestens UNDO_ENROLL_MINUTES nach der Anmeldung) können sich
 *    Schüler selbst wieder abmelden, danach ist die Anmeldung verbindlich für das Semester (undoEnrollDeadline).
 * Lehrpersonen, Klassenvorstände und Administratoren dürfen immer ein- und austragen (prüft der Aufrufer).
 */
export type RegistrationRule = {
  /** Letzter Tag des Moduls (JJJJ-MM-TT) */
  endDate: string;
  registrationStart: number | null;
  registrationEnd: number | null;
  /** Beginn des ersten Termins (ms); bis dahin ist nach dem Zeitraum eine Nachmeldung möglich */
  firstSession?: number | null;
};
export type RegistrationStatus = "open" | "late" | "upcoming" | "closed" | "ended";

/** Nachmeldung nach dem Anmeldezeitraum: bis so viele Tage vor dem ersten Termin. */
export const LATE_ENROLL_DAYS_BEFORE = 3;

/** Ende der Nachmeldung (ms) bzw. null, wenn das Modul keine Termine hat. */
export function lateEnrollEnd(firstSession: number | null | undefined): number | null {
  return firstSession == null ? null : firstSession - LATE_ENROLL_DAYS_BEFORE * 86_400_000;
}

export function registrationStatus(m: RegistrationRule, today: string, now = Date.now()): RegistrationStatus {
  if (m.endDate < today) return "ended";
  if (m.registrationStart !== null && now < m.registrationStart) return "upcoming";
  if (m.registrationEnd !== null && now > m.registrationEnd)
    return (lateEnrollEnd(m.firstSession) ?? -Infinity) > now ? "late" : "closed";
  return "open";
}

export const REGISTRATION_LABELS: Record<RegistrationStatus, string> = {
  open: "Anmeldung offen",
  late: "Nachmeldung möglich",
  upcoming: "Anmeldung beginnt bald",
  closed: "Anmeldung geschlossen",
  ended: "Beendet",
};

export function canEnroll(m: RegistrationRule, today: string, now = Date.now()): boolean {
  const status = registrationStatus(m, today, now);
  return status === "open" || status === "late";
}

/**
 * Mindestzeit, in der ein Schüler die eigene Anmeldung zurücknehmen kann (z. B. falsches Modul
 * erwischt). Gemessen in echter Zeit ab dem Eintrag, nicht mit der Demo-Uhr, weil der
 * Zeitstempel der Anmeldung immer echt ist.
 */
export const UNDO_ENROLL_MINUTES = 5;

/**
 * Bis wann ein Schüler sich selbst wieder abmelden kann:
 *  - bis zum Ende des Anmeldezeitraums (registrationEnd, nach der Schul-Uhr `now`),
 *  - mindestens aber UNDO_ENROLL_MINUTES nach der Anmeldung (echte Zeit `realNow`).
 * Danach ist die Anmeldung verbindlich. Ergebnis in echter Zeit (ms) für den Countdown,
 * `windowEnd` gesetzt, wenn der Anmeldezeitraum die Frist bestimmt; null = nicht mehr möglich.
 */
export function undoEnrollDeadline(
  enrolledAt: number | Date,
  registrationEnd: number | null,
  now: number,
  realNow = Date.now(),
): { until: number; windowEnd: number | null } | null {
  const short = +enrolledAt + UNDO_ENROLL_MINUTES * 60_000;
  const window = registrationEnd !== null && now <= registrationEnd ? realNow + (registrationEnd - now) : 0;
  if (Math.max(short, window) <= realNow) return null;
  return window > short ? { until: window, windowEnd: registrationEnd } : { until: short, windowEnd: null };
}

/** Vorgeschlagene Anmeldewochen vor dem Beginn eines Moduls. */
export const REGISTRATION_WEEKS = 2;

/**
 * Vorschlag für den Anmeldezeitraum (Tage, JJJJ-MM-TT): ab 2 Wochen vor dem Beginn
 * bis zum Tag davor.
 */
export function defaultRegistrationWindow(startDate: string): { from: string; until: string } {
  const day = (offset: number) => new Date(Date.parse(startDate) + offset * 86400000).toISOString().slice(0, 10);
  return { from: day(-7 * REGISTRATION_WEEKS), until: day(-1) };
}

export type SeatCheck = { ok: true } | { ok: false; reason: string };

export function checkSeat(enrolledCount: number, maxParticipants: number): SeatCheck {
  return enrolledCount < maxParticipants ? { ok: true } : { ok: false, reason: "Das Modul ist bereits voll." };
}

// Termine erzeugen ────────────────────────────────────────────────────────────

export const MAX_SESSIONS = 60;

export type SessionPlan = {
  schedule: Schedule;
  /** Erster Termin bzw. Beginn des Moduls (JJJJ-MM-TT) */
  startDate: string;
  /** Letzter möglicher Termin bei wöchentlicher Planung */
  endDate: string;
  /** Uhrzeit HH:MM in Schulzeit */
  time: string;
  durationMinutes: number;
  /** Bei CUSTOM: einzelne Tage JJJJ-MM-TT */
  dates?: string[];
};

/** Liefert die Startzeitpunkte aller Termine (UTC), sortiert und ohne Doppelte. */
export function planSessions(p: SessionPlan): Date[] {
  let days: string[];
  if (p.schedule === "ONCE") days = [p.startDate];
  else if (p.schedule === "WEEKLY") {
    days = [];
    for (let d = p.startDate; d <= p.endDate && days.length < MAX_SESSIONS; d = addDays(d, 7)) days.push(d);
  } else days = [...new Set(p.dates ?? [])].sort().slice(0, MAX_SESSIONS);
  return days.map((d) => zonedToUtc(d, p.time));
}

/** Zerlegt eine Eingabe wie "2026-10-01, 2026-10-08\n2026-10-15" in Tage; ungültige Einträge landen in `invalid`. */
export function parseDates(input: string): { dates: string[]; invalid: string[] } {
  const parts = input.split(/[\s,;]+/).filter(Boolean);
  const dates: string[] = [];
  const invalid: string[] = [];
  for (const raw of parts) {
    // Erlaubt auch deutsches Format TT.MM.JJJJ
    const de = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    const iso = de ? `${de[3]}-${de[2]!.padStart(2, "0")}-${de[1]!.padStart(2, "0")}` : raw;
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso);
    (ok ? dates : invalid).push(ok ? iso : raw);
  }
  return { dates, invalid };
}

/** Minuten zwischen zwei Uhrzeiten HH:MM am selben Tag (negativ, wenn "bis" vor "von" liegt). */
export function minutesBetween(from: string, to: string): number {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return m(to) - m(from);
}

// Live-Termin ─────────────────────────────────────────────────────────────────

/** Ein Termin gilt als "live" ab 15 Minuten vor Beginn bis zu seinem Ende. */
export const LIVE_LEAD_MINUTES = 15;

export function isLive(s: { startsAt: number; durationMinutes: number }, now = Date.now()): boolean {
  return now >= s.startsAt - LIVE_LEAD_MINUTES * 60000 && now <= s.startsAt + s.durationMinutes * 60000;
}

// Überschneidungen ────────────────────────────────────────────────────────────

/**
 * Zwei Termine überschneiden sich, wenn einer beginnt, bevor der andere endet.
 * Direkt aufeinanderfolgende Termine (Ende = Beginn) sind keine Überschneidung.
 * Schüler können sich nicht selbst zu einem Modul anmelden, dessen kommende Termine
 * sich mit einem bereits gebuchten Modul überschneiden (Lehrpersonen dürfen es trotzdem).
 */
export function sessionsOverlap(
  a: { startsAt: number; durationMinutes: number },
  b: { startsAt: number; durationMinutes: number },
): boolean {
  return a.startsAt < b.startsAt + b.durationMinutes * 60000 && b.startsAt < a.startsAt + a.durationMinutes * 60000;
}

// Anmeldelimit ────────────────────────────────────────────────────────────────

/** Zeitraum eines Moduls: erster bis letzter Termintag (JJJJ-MM-TT). */
export type ModuleSpan = { firstDay: string; lastDay: string };

/** Eintägige Kurse (alle Termine am selben Tag) zählen nicht zum Limit. */
export function isOneDay(span: ModuleSpan): boolean {
  return span.firstDay === span.lastDay;
}

/** Höchste Zahl gleichzeitig laufender Zeiträume (Tage jeweils einschließlich). */
function peak(spans: ModuleSpan[]): number {
  const events: [string, number][] = [];
  for (const s of spans) events.push([s.firstDay, 1], [addDays(s.lastDay, 1), -1]);
  // Ende vor Beginn am selben Tag: direkt anschließende Module laufen nicht parallel
  events.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  let current = 0;
  let max = 0;
  for (const [, delta] of events) max = Math.max(max, (current += delta));
  return max;
}

/** Höchste Zahl gleichzeitig laufender mehrtägiger Module. */
export function maxParallel(spans: ModuleSpan[]): number {
  return peak(spans.filter((s) => !isOneDay(s)));
}

/**
 * Darf sich ein Schüler selbst zu `candidate` anmelden, ohne mehr als `limit`
 * Module gleichzeitig zu besuchen? Gezählt wird nur im Zeitraum des neuen Moduls;
 * eintägige Kurse gehen immer und zählen nicht mit.
 */
export function withinParallelLimit(booked: ModuleSpan[], candidate: ModuleSpan, limit: number): boolean {
  if (isOneDay(candidate)) return true;
  const clipped = booked
    .filter((b) => !isOneDay(b) && b.firstDay <= candidate.lastDay && candidate.firstDay <= b.lastDay)
    .map((b) => ({
      firstDay: b.firstDay > candidate.firstDay ? b.firstDay : candidate.firstDay,
      lastDay: b.lastDay < candidate.lastDay ? b.lastDay : candidate.lastDay,
    }));
  return peak([...clipped, candidate]) <= limit;
}
