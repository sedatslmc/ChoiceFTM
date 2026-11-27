import { utcToZoned } from "@/lib/time";

/** Zeitpunkt (ms) → Wert für <input type="datetime-local"> in Schulzeit. */
export function toLocalInput(ms: number | null): string {
  if (ms === null) return "";
  const { day, time } = utcToZoned(new Date(ms));
  return `${day}T${time}`;
}
