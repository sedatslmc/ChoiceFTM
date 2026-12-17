
/**
 * Modularten und das Ziel pro Woche: 1 Einheit Soziales und 4 Einheiten Fachspezifisches
 * (ein Modul mit 4 Einheiten oder zwei mit je 2). Eine Einheit dauert 50 Minuten.
 */
export const MODULE_KINDS = ["SOZIAL", "FACH"] as const;
export type ModuleKind = (typeof MODULE_KINDS)[number];

export const KIND_LABELS: Record<ModuleKind, string> = { SOZIAL: "Soziales", FACH: "Fachspezifisch" };
export const KIND_HINTS: Record<ModuleKind, string> = {
  SOZIAL: "1 Einheit pro Woche",
  FACH: "zusammen 4 Einheiten pro Woche: ein Modul mit 4 oder zwei mit je 2",
};
