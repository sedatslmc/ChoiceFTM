/** Kategorien der Wahlmodule (für Filter und Kennzeichnung in der Modulwahl). */
export const CATEGORIES = ["NACHHILFE", "GESUNDHEIT", "SPORT", "KREATIV", "TECHNIK", "SPRACHEN", "SONSTIGES"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  NACHHILFE: "Nachhilfe",
  GESUNDHEIT: "Erste Hilfe & Gesundheit",
  SPORT: "Sport",
  KREATIV: "Kunst, Musik & Theater",
  TECHNIK: "Technik & Informatik",
  SPRACHEN: "Sprachen",
  SONSTIGES: "Sonstiges",
};
