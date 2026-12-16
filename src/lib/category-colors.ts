/**
 * Farbe je Modulkategorie (z. B. für die Blöcke im Stundenplan). Die Startkategorien haben
 * feste Farben; selbst angelegte Kategorien bekommen eine aus ihrem Schlüssel abgeleitete,
 * damit dieselbe Kategorie überall gleich aussieht.
 *
 * Werte sind HSL-Tripel ohne hsl(), passend zu den Farbvariablen in globals.css.
 */
import { ICON_COLORS, type IconColor } from "./icons";

const FIXED: Record<string, string> = {
  NACHHILFE: "211 100% 50%", // Blau
  GESUNDHEIT: "354 85% 52%", // Rot
  SPORT: "142 64% 40%", // Grün
  KREATIV: "291 60% 52%", // Violett
  TECHNIK: "190 85% 40%", // Türkis
  SPRACHEN: "32 95% 50%", // Orange
  SONSTIGES: "230 10% 50%", // Grau
};

const PALETTE = ["250 70% 60%", "330 75% 55%", "170 70% 36%", "48 95% 45%", "12 85% 55%", "265 55% 55%", "95 55% 40%", "200 70% 50%"];

/** `color`: von der Administration gewählte Farbe (categories.color), hat Vorrang. */
export function categoryColor(key: string, color?: string | null): string {
  if (color && color in ICON_COLORS) return ICON_COLORS[color as IconColor].hsl;
  const fixed = FIXED[key];
  if (fixed) return fixed;
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length]!;
}
