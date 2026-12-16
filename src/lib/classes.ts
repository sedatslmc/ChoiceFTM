/**
 * Klassenliste eines Schuljahres. Die Administration pflegt sie als Text
 * (eine Klasse pro Zeile oder durch Komma getrennt); Schüler wählen daraus.
 */
export function parseClasses(input: string | null | undefined): string[] {
  const list = (input ?? "")
    .split(/[\n,;]+/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => c.slice(0, 20));
  return [...new Set(list)].sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
}

/** Für die Datenbank: eine Klasse pro Zeile, leer = null. */
export function serializeClasses(input: string | null | undefined): string | null {
  const list = parseClasses(input);
  return list.length ? list.join("\n") : null;
}

// Jahrgänge ───────────────────────────────────────────────────────────────────
//
// An der Schule gibt es nur den 3., 4. und 5. Jahrgang mit je höchstens fünf
// Klassen (zusammen 15). Der Jahrgang ist die Zahl am Anfang des Klassennamens
// („3aWF“ → 3). Beim Schuljahreswechsel rückt jede Klasse um einen Jahrgang auf,
// nach der 5. Klasse ist die Schulzeit zu Ende.

export const GRADES = [3, 4, 5] as const;
export const LAST_GRADE = 5;
export const CLASSES_PER_GRADE = 5;

/** Jahrgang einer Klasse („4bWF“ → 4), null ohne Zahl am Anfang. */
export function gradeOf(className: string | null | undefined): number | null {
  const m = /^\s*(\d+)/.exec(className ?? "");
  return m ? Number(m[1]) : null;
}

/** Klasse im nächsten Schuljahr („3aWF“ → „4aWF“); null nach der 5. Klasse oder ohne Jahrgang. */
export function nextClass(className: string): string | null {
  const grade = gradeOf(className);
  if (grade === null || grade >= LAST_GRADE) return null;
  return className.trim().replace(/^\d+/, String(grade + 1));
}

/** Prüft die Klassenliste eines Schuljahres: nur 3. bis 5. Jahrgang, je höchstens fünf Klassen. */
export function classListError(list: string[]): string | null {
  const wrong = list.filter((c) => !GRADES.includes(gradeOf(c) as (typeof GRADES)[number]));
  if (wrong.length)
    return `Nur Klassen des 3. bis 5. Jahrgangs (Name beginnt mit 3, 4 oder 5). Nicht erlaubt: ${wrong.join(", ")}.`;
  for (const g of GRADES) {
    const n = list.filter((c) => gradeOf(c) === g).length;
    if (n > CLASSES_PER_GRADE) return `Im ${g}. Jahrgang gibt es höchstens ${CLASSES_PER_GRADE} Klassen (eingetragen: ${n}).`;
  }
  return null;
}

/** Vorschlag für ein neues Schuljahr: 3a–3e, 4a–4e, 5a–5e (optional mit Zusatz wie „WF“). */
export function standardClasses(suffix = ""): string[] {
  return GRADES.flatMap((g) => ["a", "b", "c", "d", "e"].map((l) => `${g}${l}${suffix}`));
}

/**
 * Jahrgang einer Klasse: Schuljahr (Endjahr, zweistellig), in dem sie in die 3. Klasse ging.
 * Die 3aWF im Schuljahr 2026/27 ist „Jahrgang 27“ und bleibt es als 4aWF (2027/28) und 5aWF (2028/29).
 */
export function cohortOf(className: string | null | undefined, schoolYearEndDate: string): string | null {
  const grade = gradeOf(className);
  const end = Number(schoolYearEndDate.slice(0, 4));
  if (grade === null || !end) return null;
  return String((end - (grade - 3)) % 100).padStart(2, "0");
}

/** „3aWF · Jahrgang 27“ */
export function classLabel(className: string | null | undefined, cohort: string | null | undefined): string {
  if (!className) return "ohne Klasse";
  return cohort ? `${className} · Jahrgang ${cohort}` : className;
}

// Klassenstufen eines Moduls ──────────────────────────────────────────────────
//
// Ein Modul kann auf bestimmte Klassenstufen beschränkt sein (z. B.
// Maturavorbereitung nur für die 5. Klasse). Gespeichert als "5" bzw. "3,4";
// leer heißt: für alle Klassenstufen.

/** "4,3,x" → [3, 4]; nur 3, 4 und 5 zählen. Alle drei gewählt = keine Beschränkung ([]). */
export function parseGrades(input: string | readonly unknown[] | null | undefined): number[] {
  const parts = Array.isArray(input) ? input.map(String) : String(input ?? "").split(/[\s,;]+/);
  const list = [...new Set(parts.map(Number))].filter((g) => GRADES.includes(g as (typeof GRADES)[number])).sort();
  return list.length === GRADES.length ? [] : list;
}

/** Für die Datenbank: "3,4", ohne Beschränkung null. */
export function serializeGrades(input: string | readonly unknown[] | null | undefined): string | null {
  const list = parseGrades(input);
  return list.length ? list.join(",") : null;
}

/** Darf ein Schüler dieser Klasse das Modul wählen? Ohne Beschränkung immer; mit Beschränkung nur mit passender Klasse. */
export function gradeAllowed(grades: string | null | undefined, className: string | null | undefined): boolean {
  const list = parseGrades(grades);
  if (!list.length) return true;
  const g = gradeOf(className);
  return g !== null && list.includes(g);
}

/** "5. Klasse", "3. und 4. Klasse"; null ohne Beschränkung. */
export function gradesLabel(grades: string | null | undefined): string | null {
  const list = parseGrades(grades);
  if (!list.length) return null;
  const parts = list.map((g) => `${g}.`);
  return `${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} und ${parts.at(-1)}` : parts[0]} Klasse`;
}
