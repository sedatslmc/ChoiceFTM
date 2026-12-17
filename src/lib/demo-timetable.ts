/**
 * Erzeugt realistisch aussehende Stundenpläne (normaler Unterricht) für Test- und Demodaten:
 * jede Klasse ihren eigenen, jede Lehrperson unterrichtet ein bis zwei Fächer und ist nie in zwei
 * Klassen gleichzeitig. Freitagnachmittag bleibt überall frei für die Wahlmodule.
 *
 * Deterministisch (gleiche Eingabe → gleicher Plan), damit Seeds reproduzierbar sind.
 */

export type DemoSubject = { name: string; hours: number; /** Einheiten am Stück, z. B. 4 für Werkstätte */ block?: number };

/** Typische Fächer einer HTL (Jahrgang 3–5), zusammen 35 Einheiten pro Woche. */
export const DEFAULT_SUBJECTS: DemoSubject[] = [
  { name: "Deutsch", hours: 3 },
  { name: "Englisch", hours: 3 },
  { name: "Angewandte Mathematik", hours: 3 },
  { name: "Naturwissenschaften", hours: 2 },
  { name: "Religion", hours: 2 },
  { name: "Bewegung und Sport", hours: 2, block: 2 },
  { name: "Geschichte und Politische Bildung", hours: 2 },
  { name: "Betriebswirtschaft", hours: 3 },
  { name: "Rechnungswesen", hours: 2 },
  { name: "Informatik", hours: 2, block: 2 },
  { name: "Konstruktion", hours: 2, block: 2 },
  { name: "Fertigungstechnik", hours: 2 },
  { name: "Labor", hours: 3, block: 3 },
  { name: "Werkstätte", hours: 4, block: 4 },
];

/** Unterrichtseinheiten à 50 Minuten; 0–5 vormittags, 6–8 nachmittags (nach der Mittagspause). */
export const UNITS: [string, string][] = [
  ["07:45", "08:35"], ["08:35", "09:25"], ["09:40", "10:30"], ["10:30", "11:20"], ["11:30", "12:20"], ["12:20", "13:10"],
  ["13:40", "14:30"], ["14:30", "15:20"], ["15:30", "16:20"],
];
const MORNING_END = 6; // Einheiten 0–5 vormittags
/** Letzte mögliche Einheit (exklusiv) je Wochentag Mo–Fr: Freitag nur vormittags bis 12:20. */
export const DAY_UNITS = [9, 7, 9, 8, 5];

/** Maximal so viele Einheiten pro Woche unterrichtet eine Lehrperson. */
export const TEACHER_LOAD = 22;

export type DemoLesson = { className: string; weekday: number; startsAt: string; endsAt: string; subject: string; teacherId: string };

/** Wie viele Lehrpersonen braucht es für diese Klassen? */
export function teachersNeeded(classes: number, subjects: readonly DemoSubject[] = DEFAULT_SUBJECTS): number {
  const total = classes * subjects.reduce((s, x) => s + x.hours, 0);
  return Math.max(subjects.length, Math.ceil((total / TEACHER_LOAD) * 1.15));
}

function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** Lehrpersonen bekommen ein Haupt- und ein Zweitfach; jedes Fach hat genug Lehrpersonen. */
function qualifications(teacherIds: readonly string[], subjects: readonly DemoSubject[], classes: number): Map<string, string[]> {
  const bySubject = new Map<string, string[]>(subjects.map((s) => [s.name, []]));
  // Bedarf je Fach in Lehrpersonen, absteigend; reihum verteilen
  const demand = subjects.map((s) => ({ s, need: (s.hours * classes) / TEACHER_LOAD }));
  const order = [...demand].sort((a, b) => b.need - a.need);
  teacherIds.forEach((id, i) => {
    const first = order[i % order.length]!.s.name;
    const second = order[(i * 7 + 3) % order.length]!.s.name;
    bySubject.get(first)!.push(id);
    if (second !== first) bySubject.get(second)!.push(id);
  });
  return bySubject;
}

/**
 * Stundenpläne für `classes`. `teacherIds` sollte mindestens teachersNeeded(classes.length) lang
 * sein, sonst bleiben einzelne Stunden frei (es gibt nie Doppelbelegungen).
 */
export function generateTimetables(
  classes: readonly string[],
  teacherIds: readonly string[],
  subjects: readonly DemoSubject[] = DEFAULT_SUBJECTS,
): DemoLesson[] {
  const qualified = qualifications(teacherIds, subjects, classes.length);
  const load = new Map<string, number>(teacherIds.map((id) => [id, 0]));
  const busy = new Set<string>(); // `${teacher}:${day}:${unit}`
  const out: DemoLesson[] = [];
  const totalUnits = subjects.reduce((sum, x) => sum + x.hours, 0);

  for (const className of classes) {
    const rand = rng(className);
    // Lehrpersonen je Fach in der Reihenfolge der Auslastung (Ausweichkandidaten, falls die erste keinen Platz hat)
    const candidates = new Map<string, string[]>();
    for (const sub of subjects) {
      const pool = qualified.get(sub.name)!.length ? qualified.get(sub.name)! : [...teacherIds];
      const others = teacherIds.filter((t) => !pool.includes(t));
      const byLoad = (list: readonly string[]) => [...list].sort((x, y) => load.get(x)! - load.get(y)!);
      candidates.set(sub.name, [...byLoad(pool), ...byLoad(others)]);
    }

    // Mehrere Versuche mit anderer Reihenfolge; der vollständigste gewinnt.
    let best: ReturnType<typeof placeClass> | null = null;
    for (let attempt = 0; attempt < 60 && (!best || best.placed < totalUnits); attempt++) {
      const result = placeClass(attempt === 0 ? rand : rng(`${className}#${attempt}`), candidates, subjects, busy);
      if (!best || result.placed > best.placed) best = result;
    }
    for (const key of best!.keys) busy.add(key);
    const { grid, teacherOf } = best!;
    for (const sub of subjects) {
      const t = teacherOf.get(sub.name);
      if (t) load.set(t, load.get(t)! + sub.hours);
    }

    // Aufeinanderfolgende Einheiten desselben Fachs zu einem Block zusammenfassen (über Pausen hinweg, nicht über Mittag)
    grid.forEach((units, day) => {
      for (let u = 0; u < units.length; ) {
        const subject = units[u];
        if (!subject) {
          u++;
          continue;
        }
        let end = u + 1;
        while (end < units.length && units[end] === subject && !(end === MORNING_END)) end++;
        out.push({ className, weekday: day, startsAt: UNITS[u]![0], endsAt: UNITS[end - 1]![1], subject, teacherId: teacherOf.get(subject)! });
        u = end;
      }
    });
  }
  return out;
}

/** Ein Versuch, die Stunden einer Klasse zu verteilen (ohne `busy` zu verändern). */
function placeClass(rand: () => number, candidates: Map<string, string[]>, subjects: readonly DemoSubject[], busy: ReadonlySet<string>) {
  const teacherOf = new Map<string, string>();
  const keys: string[] = [];
  const taken = new Set<string>();
  let placed = 0;
  // Belegung der Klasse: day → unit → Fach
  const grid: (string | null)[][] = DAY_UNITS.map((n) => Array<string | null>(n).fill(null));
  // Einheiten als Blöcke: Fächer mit `block` einmal am Stück, sonst Einzel- und Doppelstunden
  const pieces: { subject: string; len: number }[] = [];
  for (const s of subjects) {
    if (s.block) pieces.push({ subject: s.name, len: Math.min(s.block, s.hours) });
    for (let left = s.hours - (s.block ?? 0); left > 0; ) {
      const len = left >= 2 && !s.block && s.hours >= 3 && rand() < 0.3 ? 2 : 1;
      pieces.push({ subject: s.name, len });
      left -= len;
    }
  }
  pieces.sort((a, b) => b.len - a.len || (rand() < 0.5 ? -1 : 1));

  const free = (teacher: string, day: number, u: number) => !busy.has(`${teacher}:${day}:${u}`) && !taken.has(`${teacher}:${day}:${u}`);
  for (const piece of pieces) {
    // Das erste (größte) Stück eines Fachs legt die Lehrperson fest: die erste Kandidatin mit freiem Platz.
    const fixed = teacherOf.get(piece.subject);
    for (const teacher of fixed ? [fixed] : (candidates.get(piece.subject) ?? [])) {
      const fits = (day: number, start: number) => {
        const end = start + piece.len;
        if (end > DAY_UNITS[day]!) return false;
        if (start < MORNING_END && end > MORNING_END) return false; // nicht über die Mittagspause
        for (let u = start; u < end; u++) if (grid[day]![u] !== null || !free(teacher, day, u)) return false;
        return true;
      };
      const sameDay = (day: number) => grid[day]!.includes(piece.subject);
      const options: [number, number][] = [];
      for (let day = 0; day < DAY_UNITS.length; day++) for (let u = 0; u < DAY_UNITS[day]!; u++) if (fits(day, u)) options.push([day, u]);
      shuffle(options, rand);
      // Lieber vormittags und nicht zweimal dasselbe Fach am Tag
      options.sort((a, b) => Number(sameDay(a[0])) - Number(sameDay(b[0])) || Number(a[1] >= MORNING_END) - Number(b[1] >= MORNING_END));
      const spot = options[0];
      if (!spot) continue;
      const [day, start] = spot;
      teacherOf.set(piece.subject, teacher);
      for (let u = start; u < start + piece.len; u++) {
        grid[day]![u] = piece.subject;
        keys.push(`${teacher}:${day}:${u}`);
        taken.add(`${teacher}:${day}:${u}`);
        placed++;
      }
      break;
    }
  }
  return { grid, placed, keys, teacherOf };
}

/** Ein paar realistische Namen für zusätzliche Test-Lehrpersonen. */
export const DEMO_TEACHER_NAMES: [string, string][] = [
  ["Andreas", "Huber"], ["Barbara", "Fink"], ["Christian", "Moser"], ["Daniela", "Wolf"], ["Elias", "Brunner"], ["Franziska", "Gasser"],
  ["Georg", "Hämmerle"], ["Helga", "Rhomberg"], ["Ingrid", "Mathis"], ["Johannes", "Fritsch"], ["Karin", "Bösch"], ["Lukas", "Feurstein"],
  ["Martina", "Kaufmann"], ["Norbert", "Ölz"], ["Olivia", "Rüdisser"], ["Peter", "Sohm"], ["Renate", "Thaler"], ["Stefan", "Vonach"],
  ["Theresa", "Winder"], ["Ulrich", "Zudrell"], ["Verena", "Amann"], ["Walter", "Bertsch"], ["Yvonne", "Dür"], ["Klaus", "Ender"],
  ["Monika", "Fussenegger"], ["Rainer", "Grabher"], ["Sandra", "Hagen"], ["Thomas", "Jäger"], ["Ute", "Kalb"], ["Werner", "Lampert"],
];
