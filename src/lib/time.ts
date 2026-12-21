/**
 * Zeitzonen-Hilfen. Cloudflare Workers laufen in UTC; Termine werden in der
 * Ortszeit der Schule eingegeben und angezeigt und als UTC-Zeitstempel gespeichert.
 */
export const TIME_ZONE = "Europe/Berlin";

/**
 * Zeitzonen mit den Sommerzeit-Regeln der EU (MEZ/MESZ). Für sie wird der Versatz direkt
 * gerechnet: Ein Intl.DateTimeFormat pro Aufruf kostet rund 50 µs Rechenzeit, und eine Seite
 * rechnet Tausende Termine um; Cloudflare Workers erlauben im Gratis-Tarif nur 10 ms pro Anfrage.
 */
const EU_ZONES = new Set(["Europe/Berlin", "Europe/Vienna"]);

/** Letzter Sonntag eines Monats (0 = Jänner) um 01:00 UTC, Beginn bzw. Ende der Sommerzeit in der EU. */
function lastSundayOneUtc(year: number, month: number): number {
  const lastDay = Date.UTC(year, month + 1, 0);
  return lastDay - new Date(lastDay).getUTCDay() * 86400000 + 3600000;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function offsetFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** Versatz der Zeitzone zu UTC in Minuten zum angegebenen Zeitpunkt. */
export function offsetMinutes(date: Date, timeZone: string): number {
  const ms = date.getTime();
  if (EU_ZONES.has(timeZone)) {
    const year = date.getUTCFullYear();
    return ms >= lastSundayOneUtc(year, 2) && ms < lastSundayOneUtc(year, 9) ? 120 : 60;
  }
  const parts = offsetFormatter(timeZone).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - ms) / 60000);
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
  const at = new Date(date); // auch Zeitstempel als Zahl
  const local = new Date(at.getTime() + offsetMinutes(at, timeZone) * 60000);
  const iso = local.toISOString(); // Ortszeit, als wäre sie UTC: YYYY-MM-DDTHH:MM:…
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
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
