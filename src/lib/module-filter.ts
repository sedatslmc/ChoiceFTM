/**
 * Suche und Filter der Ansicht „Module wählen“, ohne Datenbankzugriff
 * (dadurch einfach zu testen, siehe tests/module-filter.test.ts).
 *
 *   q          Freitext: Titel, Beschreibung, Partner, Ort, Lehrperson, Nummer
 *   kategorie  z. B. NACHHILFE
 *   lehrkraft  Id einer Lehrperson (verantwortlich oder 2. Lehrperson)
 *   datum      JJJJ-MM-TT: Modul hat an diesem Tag einen Termin
 *   dauer      Laufzeit (ein Semester / ganzes Schuljahr) oder Stundenumfang
 *   art        Modulart: SOZIAL oder FACH
 */
import { CATEGORIES, type Category } from "./categories";
import { MODULE_KINDS, type ModuleKind } from "./module-kinds";
import { LESSON_MINUTES } from "./rules";

export const DURATIONS = {
  semester: "Ein Semester",
  jahr: "Ganzes Schuljahr",
  kurz: "Bis 15 Stunden",
  mittel: "15 bis 30 Stunden",
  lang: "Über 30 Stunden",
} as const;
export type Duration = keyof typeof DURATIONS;

export type ModuleFilter = {
  q?: string;
  kategorie?: Category;
  lehrkraft?: string;
  datum?: string;
  dauer?: Duration;
  art?: ModuleKind;
};

export type FilterableModule = {
  id: string;
  number: number;
  title: string;
  category: Category;
  description: string;
  partner: string | null;
  location: string;
  teacherId: string;
  coTeacherIds: string[];
  teacherName: string;
  plannedMinutes: number;
  startDate: string;
  endDate: string;
  kind?: ModuleKind;
};

/** Liest die Filter aus den Suchparametern; Ungültiges (auch unbekannte Kategorien) wird ignoriert. */
export function parseModuleFilter(
  params: Record<string, string | string[] | undefined>,
  categories: readonly string[] = CATEGORIES,
): ModuleFilter {
  const one = (k: string) => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const kategorie = one("kategorie");
  const datum = one("datum");
  const dauer = one("dauer");
  const art = one("art");
  return {
    q: one("q")?.slice(0, 100),
    kategorie: kategorie && categories.includes(kategorie) ? (kategorie as Category) : undefined,
    lehrkraft: one("lehrkraft"),
    datum: datum && /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : undefined,
    dauer: dauer && dauer in DURATIONS ? (dauer as Duration) : undefined,
    art: art && (MODULE_KINDS as readonly string[]).includes(art) ? (art as ModuleKind) : undefined,
  };
}

export function hasFilter(f: ModuleFilter): boolean {
  return Boolean(f.q || f.kategorie || f.lehrkraft || f.datum || f.dauer || f.art);
}

/** Kleinbuchstaben ohne Akzente, damit „fussball“ auch „Fußball“ findet. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function matchesDuration(m: FilterableModule, dauer: Duration, semesterOf: (day: string) => 1 | 2): boolean {
  const hours = m.plannedMinutes / LESSON_MINUTES;
  switch (dauer) {
    case "semester":
      return semesterOf(m.startDate) === semesterOf(m.endDate);
    case "jahr":
      return semesterOf(m.startDate) !== semesterOf(m.endDate);
    case "kurz":
      return hours <= 15;
    case "mittel":
      return hours > 15 && hours <= 30;
    case "lang":
      return hours > 30;
  }
}

/**
 * Wendet alle gesetzten Filter an (UND-verknüpft). Mehrere Suchwörter müssen alle vorkommen.
 * `sessionDays`: Termintage je Modul; `semesterOf`: Semester eines Tages im Schuljahr.
 */
export function filterModules<T extends FilterableModule>(
  modules: T[],
  f: ModuleFilter,
  sessionDays: Map<string, Set<string>>,
  semesterOf: (day: string) => 1 | 2,
): T[] {
  const words = f.q ? normalize(f.q).split(/\s+/).filter(Boolean) : [];
  return modules.filter((m) => {
    if (f.kategorie && m.category !== f.kategorie) return false;
    if (f.lehrkraft && m.teacherId !== f.lehrkraft && !m.coTeacherIds.includes(f.lehrkraft)) return false;
    if (f.datum && !sessionDays.get(m.id)?.has(f.datum)) return false;
    if (f.dauer && !matchesDuration(m, f.dauer, semesterOf)) return false;
    if (f.art && (m.kind ?? "FACH") !== f.art) return false;
    if (words.length) {
      const haystack = normalize([m.number, m.title, m.description, m.partner, m.location, m.teacherName].filter(Boolean).join(" "));
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });
}
