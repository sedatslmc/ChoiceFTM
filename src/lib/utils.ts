// Gebietsschema für Datums- und Zahlenformate (bei Bedarf z. B. auf "de-AT" oder "de-CH" ändern)
export const LOCALE = "de-DE";

import { clsx, type ClassValue } from "clsx";
import { TIME_ZONE } from "./time";
import { LESSON_MINUTES } from "./rules";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Minuten → Unterrichtsstunden (je 50 Minuten, siehe LESSON_MINUTES) mit max. 2 Nachkommastellen (z. B. 75 → 1,5). */
export function minutesToHours(minutes: number): number {
  return Math.round((minutes / LESSON_MINUTES) * 100) / 100;
}

/** Unterrichtsstunden für die Anzeige: immer ganze Zahlen (z. B. 25 h = 25 Schulstunden zu 50 Minuten). Exporte (CSV) bleiben genau. */
export function formatHours(minutes: number): string {
  return `${FMT_NUMBER.format(Math.round(minutes / LESSON_MINUTES))} h`;
}

// Formatierer einmal anlegen: new Intl.DateTimeFormat kostet pro Aufruf rund 50 µs Rechenzeit.
const FMT_DATE = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeZone: TIME_ZONE });
const FMT_DATE_TIME = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE });
const FMT_TIME = new Intl.DateTimeFormat(LOCALE, { timeStyle: "short", timeZone: TIME_ZONE });
const FMT_DAY_SHORT = new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: TIME_ZONE });
const FMT_WEEKDAY = new Intl.DateTimeFormat(LOCALE, { weekday: "short", timeZone: TIME_ZONE });
const FMT_CURRENCY = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" });
const FMT_NUMBER = new Intl.NumberFormat(LOCALE);

export function formatDate(date: Date | string | number | null | undefined): string {
  if (!date) return "–";
  return FMT_DATE.format(new Date(date));
}

export function formatDateTime(date: Date | string | number | null | undefined): string {
  if (!date) return "–";
  return FMT_DATE_TIME.format(new Date(date));
}

export function formatTime(date: Date | string | number): string {
  return FMT_TIME.format(new Date(date));
}

/** z. B. "12:00–14:15" */
export function formatTimeRange(startsAt: Date | string | number, durationMinutes: number): string {
  const start = new Date(startsAt).getTime();
  return `${formatTime(start)}–${formatTime(start + durationMinutes * 60000)}`;
}

/** z. B. "Di., 15.09.2026" */
export function formatDayShort(date: Date | string | number): string {
  return FMT_DAY_SHORT.format(new Date(date));
}

export function formatCurrency(cents: number | null | undefined): string {
  if (cents == null) return "–";
  return FMT_CURRENCY.format(cents / 100);
}

/**
 * Anrede, wenn nur der Nachname bekannt ist (Lehrpersonen ohne eingetragenen Vornamen).
 * "Prof." ist an der HTL die übliche Anrede für Lehrpersonen und passt für alle Geschlechter.
 */
export const NAME_PREFIX = "Prof.";

type NameParts = { firstName: string; lastName: string };

/** "Vorname Nachname", ohne Vornamen "Prof. Nachname". */
export function fullName(user: NameParts): string {
  const first = user.firstName.trim();
  return first ? `${first} ${user.lastName}` : `${NAME_PREFIX} ${user.lastName}`;
}

/** Kurze Anrede, z. B. für "Hallo …": der Vorname, ohne Vornamen "Prof. Nachname". */
export function callName(user: NameParts): string {
  return user.firstName.trim() || `${NAME_PREFIX} ${user.lastName}`;
}

/** Für Listen: "Nachname, Vorname", ohne Vornamen nur der Nachname; mit Kürzel z. B. "Schmid (SCHT)". */
export function listName(user: NameParts & { shortCode?: string | null }): string {
  const first = user.firstName.trim();
  const name = first ? `${user.lastName}, ${first}` : user.lastName;
  return user.shortCode ? `${name} (${user.shortCode})` : name;
}

export function initials(user: NameParts): string {
  const first = user.firstName.trim();
  return (first ? `${first.charAt(0)}${user.lastName.charAt(0)}` : user.lastName.replace(/[^\p{L}]/gu, "").slice(0, 2)).toUpperCase();
}

/** Fortschritt in Prozent, auf 0–100 begrenzt. */
export function progressPercent(done: number, target: number): number {
  if (target <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((done / target) * 100)));
}

/** Kurzer Wochentag, z. B. "Di" */
export function formatWeekday(date: Date | string): string {
  return FMT_WEEKDAY.format(new Date(date)).replace(".", "");
}
