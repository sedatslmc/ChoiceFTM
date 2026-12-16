/**
 * Kategorien der Wahlmodule (für Filter und Kennzeichnung in der Modulwahl).
 *
 * Die gültigen Kategorien stehen in der Tabelle `categories` und werden von der
 * Administration gepflegt (Seite /kategorien). Die Liste hier sind nur die
 * Startwerte (Migration 0010) und die Kategorien der Vorschau im Tutorial.
 */
export const CATEGORIES = ["NACHHILFE", "GESUNDHEIT", "SPORT", "KREATIV", "TECHNIK", "SPRACHEN", "SONSTIGES"] as const;
/** Schlüssel einer Kategorie, z. B. "NACHHILFE" (frei wählbar durch die Administration). */
export type Category = string;
export const CATEGORY_LABELS: Record<string, string> = {
  NACHHILFE: "Nachhilfe",
  GESUNDHEIT: "Erste Hilfe & Gesundheit",
  SPORT: "Sport",
  KREATIV: "Kunst, Musik & Theater",
  TECHNIK: "Technik & Informatik",
  SPRACHEN: "Sprachen",
  SONSTIGES: "Sonstiges",
};

/** Kategorie, wie sie Seiten und Formulare brauchen. */
export type CategoryOption = { key: string; label: string; highlight: boolean; icon: string; color: string };

/** Fallback, wenn eine Kategorie inzwischen gelöscht wurde. */
export const FALLBACK_CATEGORY = "SONSTIGES";

/** Bezeichnung einer Kategorie aus der Liste (oder der Schlüssel selbst, falls unbekannt). */
export function categoryLabel(list: readonly CategoryOption[], key: string): string {
  return list.find((c) => c.key === key)?.label ?? CATEGORY_LABELS[key] ?? key;
}

/** Schlüssel aus einer Bezeichnung: "Kunst & Musik" → "KUNST_MUSIK" (eindeutig gemacht mit _2, _3 …). */
export function categoryKey(label: string, taken: readonly string[]): string {
  const base =
    label
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/ß/g, "SS")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 30) || "KATEGORIE";
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}_${i}`;
  return key;
}
