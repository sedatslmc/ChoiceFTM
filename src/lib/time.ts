/**
 * Zeitzonen-Hilfen. Cloudflare Workers laufen in UTC; Termine werden in der
 * Ortszeit der Schule eingegeben und angezeigt und als UTC-Zeitstempel gespeichert.
 */
export const TIME_ZONE = "Europe/Berlin";

/** Versatz der Zeitzone zu UTC in Minuten zum angegebenen Zeitpunkt. */
function offsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - date.getTime()) / 60000);
}

/** Ortszeit (YYYY-MM-DD, HH:MM) → UTC-Zeitpunkt. */
export function zonedToUtc(day: string, time: string, timeZone = TIME_ZONE): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // Zweimal korrigieren, damit auch Tage mit Zeitumstellung stimmen.
  let result = guess - offsetMinutes(new Date(guess), timeZone) * 60000;
  result = guess - offsetMinutes(new Date(result), timeZone) * 60000;
  return new Date(result);
}

/** UTC-Zeitpunkt → Ortsdatum (YYYY-MM-DD) und -uhrzeit (HH:MM). */
export function utcToZoned(date: Date, timeZone = TIME_ZONE): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** Kalendertag (YYYY-MM-DD) um n Tage verschieben. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Kalendertag um n Monate verschieben (Tag wird auf das Monatsende begrenzt). */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

export function todayInSchool(): string {
  return utcToZoned(new Date()).day;
}

/** Ganze Kalendertage (Schulzeit) von `today` (JJJJ-MM-TT) bis zum Tag des Zeitpunkts `ms`. */
export function schoolDayDiff(today: string, ms: number): number {
  const day = utcToZoned(new Date(ms)).day;
  return Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
}
