/**
 * Unterrichtsstunden der Schule (je 50 Minuten). Module finden normalerweise an einem Halbtag
 * statt und übernehmen diese Zeiten („3. bis 7. Stunde“); externe Module können eine eigene
 * Uhrzeit angeben. Pausen: 09:35–09:50 und 14:50–15:00, die Mittagspause variiert.
 */
export type Period = { n: number; from: string; to: string };

export const PERIODS: Period[] = [
  { n: 1, from: "07:55", to: "08:45" },
  { n: 2, from: "08:45", to: "09:35" },
  { n: 3, from: "09:50", to: "10:40" },
  { n: 4, from: "10:40", to: "11:30" },
  { n: 5, from: "11:30", to: "12:20" },
  { n: 6, from: "12:20", to: "13:10" },
  { n: 7, from: "13:10", to: "14:00" },
  { n: 8, from: "14:00", to: "14:50" },
  { n: 9, from: "15:00", to: "15:50" },
  { n: 10, from: "15:50", to: "16:40" },
  { n: 11, from: "16:40", to: "17:25" },
];

/** Von–Bis-Uhrzeit für „Stunde a bis Stunde b“. */
export function periodRange(first: number, last: number): { time: string; endTime: string } | null {
  const a = PERIODS.find((p) => p.n === first);
  const b = PERIODS.find((p) => p.n === last);
  if (!a || !b || b.n < a.n) return null;
  return { time: a.from, endTime: b.to };
}

/** Passt eine Uhrzeit genau auf Schulstunden? Dann „3.–7. Stunde“, sonst null. */
export function periodsOf(time: string, endTime: string): { first: number; last: number } | null {
  const a = PERIODS.find((p) => p.from === time);
  const b = PERIODS.find((p) => p.to === endTime);
  return a && b && b.n >= a.n ? { first: a.n, last: b.n } : null;
}

/** z. B. "3.–7. Stunde" oder "5. Stunde" */
export function periodLabel(first: number, last: number): string {
  return first === last ? `${first}. Stunde` : `${first}.–${last}. Stunde`;
}

/** Anzahl Unterrichtseinheiten (für Hinweise wie „5 Einheiten“). */
export function periodCount(first: number, last: number): number {
  return last - first + 1;
}
