/**
 * Normaler Unterricht einer Klasse (Stammstundenplan), wie ihn die Administration einträgt.
 * Eine Zeile pro Block, z. B.
 *
 *   Mo 07:45-09:25 Mathematik (Berger)
 *   Fr 07:45-08:35 Deutsch (Katharina Berger)
 *
 * Wochentag (Mo–Sa, auch ausgeschrieben), Von–Bis, Fach und in Klammern optional die
 * Lehrperson (Nachname, bei gleichen Nachnamen Vor- und Nachname). Der Stundenplan zeigt diese
 * Blöcke grau hinter den Wahlmodulen; Lehrpersonen sehen ihre eigenen Stunden.
 */

export type Lesson = { weekday: number; startsAt: string; endsAt: string; subject: string };
/** Eingelesene Zeile: Lehrperson noch als Text (wird beim Speichern einer Person zugeordnet). */
export type ParsedLesson = Lesson & { teacher: string | null; line: number };

const DAYS: Record<string, number> = {
  mo: 0, montag: 0, di: 1, dienstag: 1, mi: 2, mittwoch: 2, do: 3, donnerstag: 3, fr: 4, freitag: 4, sa: 5, samstag: 5, so: 6, sonntag: 6,
};
export const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const DEFAULT_SUBJECT = "Unterricht";

const time = (raw: string): string | null => {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(raw);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

const byTime = (a: Lesson, b: Lesson) => a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt);

/** Text (eine Zeile pro Block) → Blöcke; fehlerhafte Zeilen kommen mit Zeilennummer zurück. */
export function parseLessons(text: string): { lessons: ParsedLesson[]; errors: string[] } {
  const lessons: ParsedLesson[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const m = /^([A-Za-zÄÖÜäöü]+)\.?\s+(\d{1,2}[:.]\d{2})\s*(?:-|–|bis)\s*(\d{1,2}[:.]\d{2})\s*(.*)$/.exec(trimmed);
    const weekday = m ? DAYS[m[1]!.toLowerCase()] : undefined;
    const from = m ? time(m[2]!) : null;
    const to = m ? time(m[3]!) : null;
    if (!m || weekday === undefined || !from || !to) {
      errors.push(`Zeile ${i + 1} „${trimmed}“: bitte so schreiben: Mo 07:45-09:25 Mathematik (Berger)`);
      return;
    }
    if (to <= from) {
      errors.push(`Zeile ${i + 1} „${trimmed}“: das Ende muss nach dem Beginn liegen.`);
      return;
    }
    const rest = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(m[4]!.trim())!;
    lessons.push({
      weekday,
      startsAt: from,
      endsAt: to,
      subject: rest[1]!.trim().slice(0, 60) || DEFAULT_SUBJECT,
      teacher: rest[2]?.trim() || null,
      line: i + 1,
    });
  });
  lessons.sort(byTime);
  return { lessons, errors };
}

type TeacherRef = { id: string; firstName: string; lastName: string };

/**
 * Lehrperson aus dem Text in Klammern finden: Nachname (wenn eindeutig) oder Vor- und Nachname,
 * Groß-/Kleinschreibung egal. Null, wenn niemand oder mehrere passen.
 */
export function findTeacher<T extends TeacherRef>(teachers: readonly T[], name: string): T | "ambiguous" | null {
  const n = name.toLowerCase().replace(/\s+/g, " ").trim();
  const full = teachers.filter((t) => `${t.firstName} ${t.lastName}`.toLowerCase() === n || `${t.lastName} ${t.firstName}`.toLowerCase() === n);
  if (full.length === 1) return full[0]!;
  const last = teachers.filter((t) => t.lastName.toLowerCase() === n);
  if (last.length === 1) return last[0]!;
  return last.length > 1 ? "ambiguous" : null;
}

/** Blöcke → Text für das Eingabefeld (Lehrperson mit Nachname, bei Namensgleichheit voll). */
export function formatLessons(lessons: readonly (Lesson & { teacher?: TeacherRef | null })[], allTeachers: readonly TeacherRef[] = []): string {
  const label = (t: TeacherRef) =>
    allTeachers.filter((x) => x.lastName.toLowerCase() === t.lastName.toLowerCase()).length > 1 ? `${t.firstName} ${t.lastName}` : t.lastName;
  return [...lessons]
    .sort(byTime)
    .map((l) => {
      const subject = l.subject === DEFAULT_SUBJECT && !l.teacher ? "" : ` ${l.subject}`;
      return `${WEEKDAY_SHORT[l.weekday]} ${l.startsAt}-${l.endsAt}${subject}${l.teacher ? ` (${label(l.teacher)})` : ""}`;
    })
    .join("\n");
}
