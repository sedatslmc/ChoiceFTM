
/**
 * Modularten und das Ziel am Wahlmodul-Tag: 1 Einheit Soziales und 4 Einheiten Fachspezifisches
 * (ein Modul mit 4 Einheiten oder zwei mit je 2). Eine Einheit dauert 50 Minuten.
 */
export const MODULE_KINDS = ["SOZIAL", "FACH"] as const;
export type ModuleKind = (typeof MODULE_KINDS)[number];

export const KIND_LABELS: Record<ModuleKind, string> = { SOZIAL: "Soziales", FACH: "Fachspezifisch" };
export const KIND_HINTS: Record<ModuleKind, string> = {
  SOZIAL: "1 Einheit am Wahlmodul-Tag",
  FACH: "zusammen 4 Einheiten: ein Modul mit 4 oder zwei mit je 2",
};
/** Einheiten pro Woche, die ein Schüler je Art braucht */
export const KIND_TARGET_UNITS: Record<ModuleKind, number> = { SOZIAL: 1, FACH: 4 };
export const UNIT_MINUTES = 50;

/** Minuten → Unterrichtseinheiten (gerundet, eine 45-Minuten-Stunde zählt als eine). */
export function units(minutes: number): number {
  return Math.round(minutes / UNIT_MINUTES);
}

/** Einheiten pro Art aus Terminen einer Woche. */
export function unitsByKind(sessions: readonly { kind: string; durationMinutes: number }[]): Record<ModuleKind, number> {
  const out: Record<ModuleKind, number> = { SOZIAL: 0, FACH: 0 };
  for (const s of sessions) if (s.kind === "SOZIAL" || s.kind === "FACH") out[s.kind] += units(s.durationMinutes);
  return out;
}
