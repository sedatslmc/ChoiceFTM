/**
 * Alle Rechenregeln von ChoiceFTM an einer Stelle, ohne Datenbankzugriff
 * (dadurch einfach zu testen, siehe tests/rules.test.ts).
 *
 *   Absolvierte Stunden = Summe der Termine, bei denen der Schüler anwesend war
 *   Offene Stunden      = Stundenziel − absolvierte Stunden (nie unter 0)
 *   Anwesenheitsquote   = besuchte Stunden ÷ stattgefundene Modulstunden × 100
 *   Ampel               = grün ab 80 %, gelb ab 60 %, rot darunter, neutral ohne Termin
 *   Erfolgreich         = Modul abgeschlossen und Quote ≥ 80 %
 *
 * "Stattgefunden" heißt: Für den Termin ist die Anwesenheit des Schülers erfasst.
 */
import { addDays, zonedToUtc } from "./time";
import type { Schedule } from "@/db/schema";

export const GREEN_FROM = 80;
export const YELLOW_FROM = 60;
export const SUCCESS_QUOTA = GREEN_FROM;

export type Light = "green" | "yellow" | "red" | "neutral";

export const LIGHT_LABELS: Record<Light, string> = {
  green: "Grün",
  yellow: "Gelb",
  red: "Rot",
  neutral: "Noch nicht begonnen",
};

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

/** Offene Minuten bis zum Stundenziel (Ziel in Stunden). */
export function openMinutes(targetHours: number, completedMinutes: number): number {
  return Math.max(0, targetHours * 60 - completedMinutes);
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
  return plannedMinutes < targetHours * 60;
}

// Anmeldezeitraum ─────────────────────────────────────────────────────────────

export type RegistrationWindow = { registrationStart: number | null; registrationEnd: number | null };
export type RegistrationStatus = "not-set" | "upcoming" | "open" | "closed";

export function registrationStatus(w: RegistrationWindow, now = Date.now()): RegistrationStatus {
  if (w.registrationStart === null || w.registrationEnd === null) return "not-set";
  if (now < w.registrationStart) return "upcoming";
  if (now > w.registrationEnd) return "closed";
  return "open";
}

export const REGISTRATION_LABELS: Record<RegistrationStatus, string> = {
  "not-set": "Nicht freigeschaltet",
  upcoming: "Beginnt bald",
  open: "Geöffnet",
  closed: "Geschlossen",
};

/**
 * Darf sich ein Schüler jetzt an- oder abmelden? Nur im Anmeldezeitraum.
 * Administratoren dürfen immer ändern (das prüft der Aufrufer).
 */
export function canStudentChange(w: RegistrationWindow, now = Date.now()): boolean {
  return registrationStatus(w, now) === "open";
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
