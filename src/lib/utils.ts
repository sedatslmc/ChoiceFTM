// Gebietsschema für Datums- und Zahlenformate (bei Bedarf z. B. auf "de-AT" oder "de-CH" ändern)
export const LOCALE = "de-DE";

import { clsx, type ClassValue } from "clsx";
import { TIME_ZONE } from "./time";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Minuten → Stunden mit max. 2 Nachkommastellen (z. B. 90 → 1,5). */
export function minutesToHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

/** Stunden für die Anzeige: immer ganze Zahlen (z. B. 25 h). Exporte (CSV) bleiben genau. */
export function formatHours(minutes: number): string {
  return `${Math.round(minutes / 60).toLocaleString(LOCALE)} h`;
}

export function formatDate(date: Date | string | number | null | undefined): string {
  if (!date) return "–";
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeZone: TIME_ZONE }).format(new Date(date));
}

export function formatDateTime(date: Date | string | number | null | undefined): string {
  if (!date) return "–";
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(
    new Date(date),
  );
}

export function formatTime(date: Date | string | number): string {
  return new Intl.DateTimeFormat(LOCALE, { timeStyle: "short", timeZone: TIME_ZONE }).format(new Date(date));
}

/** z. B. "12:00–14:15" */
export function formatTimeRange(startsAt: Date | string | number, durationMinutes: number): string {
  const start = new Date(startsAt).getTime();
  return `${formatTime(start)}–${formatTime(start + durationMinutes * 60000)}`;
}

/** z. B. "Di., 15.09.2026" */
export function formatDayShort(date: Date | string | number): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: TIME_ZONE }).format(
    new Date(date),
  );
}

export function formatCurrency(cents: number | null | undefined): string {
  if (cents == null) return "–";
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function fullName(user: { firstName: string; lastName: string }): string {
  return `${user.firstName} ${user.lastName}`;
}

export function initials(user: { firstName: string; lastName: string }): string {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
}

/** Fortschritt in Prozent, auf 0–100 begrenzt. */
export function progressPercent(done: number, target: number): number {
  if (target <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((done / target) * 100)));
}

/** Kurzer Wochentag, z. B. "Di" */
export function formatWeekday(date: Date | string): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "short", timeZone: TIME_ZONE }).format(new Date(date)).replace(".", "");
}
