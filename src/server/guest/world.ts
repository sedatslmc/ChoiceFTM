import "server-only";

import { standardClasses } from "@/lib/classes";
import { DEMO_TEACHER_NAMES, generateTimetables, teachersNeeded } from "@/lib/demo-timetable";
import { addDays, utcToZoned, zonedToUtc } from "@/lib/time";
import { migrateDatabase } from "@/db/migrate";

/**
 * Testumgebung für den Gastzugang (QR-Code in der Präsentation).
 *
 * Eine eigene D1-Datenbank (Binding DEMO_DB) mit demselben Schema wie die echte.
 * Sie wird mit einer kleinen, glaubwürdigen Schule rund um das heutige Datum
 * gefüllt: Schuljahr, Lehrpersonen, Schüler, Module, Termine und Anwesenheiten.
 * Im Modul „Robotik & Programmieren“ läuft immer gerade ein Termin, damit
 * Zuschauer als Lehrperson die Anwesenheit live erfassen können.
 *
 * Die echte Datenbank wird hier nie angefasst.
 */

export const GUEST_TEACHER_ID = "gast-lehrer";
export const LIVE_MODULE_ID = "gast-modul-robotik";
const YEAR_ID = "gast-schuljahr";
const UNUSABLE_HASH = "gast-kein-passwort";
const MAX_GUEST_STUDENTS = 300;
/** So lange bleibt der Gastzugang nach dem Einblenden des QR-Codes offen. */
export const OPEN_HOURS = 4;
/** Bei Änderungen an der Testschule erhöhen: Sie wird dann beim nächsten Öffnen neu aufgesetzt. */
const WORLD_VERSION = "4";

type Value = string | number | null;
type Row = Record<string, Value>;

// Hilfsfunktionen ────────────────────────────────────────────────────────────

/** Mehrzeilige INSERTs mit höchstens 100 Parametern (Grenze von D1). */
function inserts(d1: D1Database, table: string, rows: Row[]): D1PreparedStatement[] {
  if (!rows.length) return [];
  const cols = Object.keys(rows[0]!);
  const per = Math.max(1, Math.floor(100 / cols.length));
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += per) {
    const part = rows.slice(i, i + per);
    const sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES ${part.map(() => `(${cols.map(() => "?").join(", ")})`).join(", ")}`;
    out.push(d1.prepare(sql).bind(...part.flatMap((r) => cols.map((c) => r[c] ?? null))));
  }
  return out;
}

async function runBatches(d1: D1Database, statements: D1PreparedStatement[]) {
  for (let i = 0; i < statements.length; i += 50) await d1.batch(statements.slice(i, i + 50));
}

/** Wochentag eines Kalendertags (0 = Sonntag). */
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Kleiner, reproduzierbarer Zufall (damit die Testschule immer gleich aussieht). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// Meta-Tabelle (nur in der Testdatenbank) ───────────────────────────────────

async function ensureMeta(d1: D1Database) {
  await d1.prepare("CREATE TABLE IF NOT EXISTS guest_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
}

async function getMeta(d1: D1Database): Promise<Record<string, string>> {
  const { results } = await d1.prepare("SELECT key, value FROM guest_meta").all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

function setMeta(d1: D1Database, key: string, value: string) {
  return d1.prepare("INSERT INTO guest_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value);
}

/** Schema und Meta-Tabelle der Testdatenbank sicherstellen. */
export async function prepareDemo(d1: D1Database) {
  await migrateDatabase(d1, "demo");
  await ensureMeta(d1);
}

// Status ───────────────────────────────────────────────────────────────────

export type GuestStatus = {
  /** Gastzugang offen bis (ms) oder null */
  openUntil: number | null;
  /** Testschule zuletzt aufgesetzt (ms) oder null */
  seededAt: number | null;
  /** Gäste seit dem letzten Aufsetzen */
  students: number;
  /** davon im Live-Modul angemeldet */
  liveEnrolled: number;
  /** Anwesenheiten, die Gäste im laufenden Termin erfasst haben */
  livePresent: number;
};

export async function guestStatus(d1: D1Database, now = Date.now()): Promise<GuestStatus> {
  await prepareDemo(d1);
  const meta = await getMeta(d1);
  const openUntil = Number(meta.open_until) || null;
  const [students, live, present] = await d1.batch<{ n: number }>([
    d1.prepare("SELECT count(*) AS n FROM users WHERE id LIKE 'gast-s-%'"),
    d1.prepare("SELECT count(*) AS n FROM enrollments e WHERE e.module_id = ? AND e.student_id LIKE 'gast-s-%'").bind(LIVE_MODULE_ID),
    d1
      .prepare(
        `SELECT count(*) AS n FROM attendances a JOIN sessions s ON s.id = a.session_id
         WHERE s.module_id = ? AND a.present = 1 AND s.starts_at <= ? AND s.starts_at + s.duration_minutes * 60000 >= ?`,
      )
      .bind(LIVE_MODULE_ID, now + 15 * 60000, now),
  ]);
  return {
    openUntil: openUntil && openUntil > now ? openUntil : null,
    seededAt: Number(meta.seeded_at) || null,
    students: students?.results[0]?.n ?? 0,
    liveEnrolled: live?.results[0]?.n ?? 0,
    livePresent: present?.results[0]?.n ?? 0,
  };
}

export async function setOpen(d1: D1Database, until: number | null) {
  await setMeta(d1, "open_until", String(until ?? 0)).run();
}

export async function isOpen(d1: D1Database, now = Date.now()): Promise<boolean> {
  await prepareDemo(d1);
  return Number((await getMeta(d1)).open_until) > now;
}

/** Testschule aufsetzen, wenn sie fehlt oder von einem früheren Tag stammt (jede Präsentation startet frisch). */
export async function seedIfStale(d1: D1Database, now = Date.now()) {
  await prepareDemo(d1);
  const meta = await getMeta(d1);
  const seededAt = Number(meta.seeded_at);
  const today = utcToZoned(new Date(now)).day;
  if (!seededAt || utcToZoned(new Date(seededAt)).day !== today || meta.world_version !== WORLD_VERSION) await seedWorld(d1, now);
  else await ensureLiveSession(d1, now);
}

// Testschule ─────────────────────────────────────────────────────────────────

const TEACHERS = [
  { id: GUEST_TEACHER_ID, first: "Test", last: "Lehrer" },
  { id: "gast-l-huber", first: "Markus", last: "Huber" },
  { id: "gast-l-fink", first: "Julia", last: "Fink" },
  { id: "gast-l-moser", first: "Thomas", last: "Moser" },
  { id: "gast-l-winkler", first: "Sabine", last: "Winkler" },
];

const FIRST = [
  "Lena",
  "Jonas",
  "Mia",
  "Elias",
  "Emma",
  "Noah",
  "Hannah",
  "Paul",
  "Lea",
  "Felix",
  "Sophie",
  "David",
  "Laura",
  "Luca",
  "Marie",
  "Ben",
  "Sarah",
  "Leon",
  "Nina",
  "Tobias",
  "Clara",
  "Simon",
  "Valentina",
  "Jakob",
  "Amelie",
  "Fabian",
  "Johanna",
  "Moritz",
  "Katharina",
  "Lukas",
];
const LAST = [
  "Gruber",
  "Wagner",
  "Bauer",
  "Pichler",
  "Steiner",
  "Mayer",
  "Hofer",
  "Leitner",
  "Fischer",
  "Schmid",
  "Winter",
  "Brunner",
  "Eder",
  "Wolf",
  "Aigner",
];
/** 3. bis 5. Jahrgang mit je 5 Klassen (3aWF … 5eWF) */
const CLASSES = standardClasses("WF");

type ModuleDef = {
  key: string;
  teacher: string;
  title: string;
  category: string;
  description: string;
  location: string;
  partner?: string;
  /** WEEKLY: Wochentag (0–6) oder "today" (Wochentag der Präsentation); ONCE: Tag relativ zu heute */
  weekday?: number | "today";
  onceOffset?: number;
  time: string;
  minutes: number;
  max: number;
  /** Indizes der Schüler, die angemeldet sind */
  students: number[];
};

function schoolYearAround(today: string) {
  const y = Number(today.slice(0, 4));
  const start = Number(today.slice(5, 7)) >= 8 ? y : y - 1;
  return {
    name: `${start}/${String(start + 1).slice(2)}`,
    startDate: `${start}-09-08`,
    endDate: `${start + 1}-07-03`,
    semester2Start: `${start + 1}-02-09`,
  };
}

/** Alles löschen und die Testschule rund um `now` neu anlegen. */
export async function seedWorld(d1: D1Database, now = Date.now()) {
  await prepareDemo(d1);
  const today = utcToZoned(new Date(now)).day;
  const year = schoolYearAround(today);
  const inSem2 = today >= year.semester2Start;
  const semStart = inSem2 ? year.semester2Start : year.startDate;
  const semEnd = inSem2 ? year.endDate : addDays(year.semester2Start, -1);
  const todayDow = weekday(today);
  // Wochentage Mo–Fr ohne den heutigen: Dort liegt nur das Live-Modul, damit Gäste sich ohne Überschneidung anmelden können.
  const otherDays = [1, 2, 3, 4, 5].filter((d) => d !== todayDow);
  const day = (i: number) => otherDays[i % otherDays.length]!;
  const random = rng(Number(today.replaceAll("-", "")));

  const students = FIRST.map((first, i) => ({
    id: `gast-schueler-${i + 1}`,
    first,
    last: LAST[(i * 7) % LAST.length]!,
    className: CLASSES[i % CLASSES.length]!,
  }));
  const pick = (from: number, n: number) => Array.from({ length: n }, (_, k) => (from + k * 7) % students.length);

  const defs: ModuleDef[] = [
    {
      key: "robotik",
      teacher: GUEST_TEACHER_ID,
      title: "Robotik & Programmieren",
      category: "TECHNIK",
      weekday: "today",
      time: "13:30",
      minutes: 100,
      max: 400,
      location: "EDV-Saal 2",
      students: pick(0, 9),
      description:
        "Neu in diesem Semester! Wir bauen und programmieren kleine Roboter, die Linien folgen, Hindernissen ausweichen und gemeinsam Aufgaben lösen. Keine Vorkenntnisse nötig.",
    },
    {
      key: "mathe",
      teacher: GUEST_TEACHER_ID,
      title: "Lernhilfe Mathematik",
      category: "NACHHILFE",
      weekday: day(0),
      time: "14:00",
      minutes: 50,
      max: 20,
      location: "Raum 1.14",
      students: pick(1, 7),
      description: "Hausübungen, Schularbeitsvorbereitung und Fragen aus dem Unterricht in kleinen Gruppen.",
    },
    {
      key: "bouldern",
      teacher: "gast-l-huber",
      title: "Bouldern",
      category: "SPORT",
      weekday: day(1),
      time: "15:00",
      minutes: 90,
      max: 16,
      location: "Kletterhalle Dornbirn",
      partner: "Alpenverein Dornbirn",
      students: pick(2, 12),
      description: "Klettern ohne Seil in Absprunghöhe: Technik, Kraft und Mut, betreut von Trainern des Alpenvereins.",
    },
    {
      key: "theater",
      teacher: "gast-l-fink",
      title: "Theater-AG",
      category: "KREATIV",
      weekday: day(2),
      time: "14:00",
      minutes: 100,
      max: 20,
      location: "Festsaal",
      students: pick(3, 10),
      description: "Improvisation, Sprechen vor Publikum und am Ende eine kleine Aufführung für die Schule.",
    },
    {
      key: "english",
      teacher: "gast-l-fink",
      title: "English Conversation",
      category: "SPRACHEN",
      weekday: day(3),
      time: "13:30",
      minutes: 50,
      max: 400,
      location: "Raum 2.03",
      students: pick(4, 8),
      description: "Speaking practice in small groups: everyday situations, presentations and job interviews.",
    },
    {
      key: "fotografie",
      teacher: "gast-l-moser",
      title: "Fotografie",
      category: "KREATIV",
      weekday: day(1),
      time: "13:30",
      minutes: 80,
      max: 14,
      location: "Raum 0.08",
      students: pick(5, 9),
      description: "Kamera, Licht und Bildaufbau, mit Fotospaziergängen rund um die Schule.",
    },
    {
      key: "fit",
      teacher: "gast-l-winkler",
      title: "Fit & Gesund",
      category: "GESUNDHEIT",
      weekday: day(2),
      time: "07:00",
      minutes: 45,
      max: 24,
      location: "Turnsaal",
      students: pick(6, 11),
      description: "Bewegung am Morgen, Ernährung und Entspannung: was im Schulalltag wirklich hilft.",
    },
    {
      key: "volleyball",
      teacher: "gast-l-winkler",
      title: "Volleyball",
      category: "SPORT",
      weekday: day(3),
      time: "15:30",
      minutes: 90,
      max: 18,
      location: "Turnsaal",
      students: pick(7, 12),
      description: "Training und kleine Turniere gegen andere Schulen.",
    },
    {
      key: "erstehilfe",
      teacher: "gast-l-moser",
      title: "Erste-Hilfe-Grundkurs",
      category: "GESUNDHEIT",
      onceOffset: -30,
      time: "08:00",
      minutes: 480,
      max: 400,
      location: "Rotes Kreuz Dornbirn",
      partner: "Rotes Kreuz",
      students: pick(8, 14),
      description: "Eintägiger Grundkurs mit Bestätigung: Notruf, stabile Seitenlage, Herzdruckmassage und Verbände.",
    },
    {
      key: "workshop",
      teacher: "gast-l-huber",
      title: "Bewerbungstraining",
      category: "SONSTIGES",
      onceOffset: 10,
      time: "09:00",
      minutes: 240,
      max: 30,
      location: "Festsaal",
      partner: "AMS Vorarlberg",
      students: pick(9, 6),
      description: "Lebenslauf, Anschreiben und ein echtes Probe-Bewerbungsgespräch an einem Vormittag.",
    },
  ];

  const users: Row[] = [
    ...TEACHERS.map((t) => ({
      id: t.id,
      email: `${t.first}.${t.last}@schule.example`.toLowerCase(),
      first_name: t.first,
      last_name: t.last,
      role: "TEACHER",
      class_name: null,
      password_hash: UNUSABLE_HASH,
      login_key: crypto.randomUUID(),
      active: 1,
    })),
    ...students.map((s) => ({
      id: s.id,
      email: `${s.first}.${s.last}@student.schule.example`.toLowerCase(),
      first_name: s.first,
      last_name: s.last,
      role: "STUDENT",
      class_name: s.className,
      password_hash: UNUSABLE_HASH,
      login_key: crypto.randomUUID(),
      active: 1,
    })),
  ];

  // Kollegium ohne Wahlmodul, damit jede Klasse einen vollen Stundenplan hat (Freitagnachmittag frei)
  const staff = TEACHERS.map((t) => t.id);
  DEMO_TEACHER_NAMES.slice(0, Math.max(0, teachersNeeded(CLASSES.length) - staff.length)).forEach(([first, last], i) => {
    const id = `gast-k-${i}`;
    staff.push(id);
    users.push({
      id,
      email: `kollegium${i}@schule.example`,
      first_name: first,
      last_name: last,
      role: "TEACHER",
      class_name: null,
      password_hash: UNUSABLE_HASH,
      login_key: crypto.randomUUID(),
      active: 1,
    });
  });
  const lessons: Row[] = generateTimetables(CLASSES, staff).map((l, i) => ({
    id: `gast-u-${i}`,
    school_year_id: YEAR_ID,
    class_name: l.className,
    weekday: l.weekday,
    starts_at: l.startsAt,
    ends_at: l.endsAt,
    subject: l.subject,
    teacher_id: l.teacherId,
  }));

  const modules: Row[] = [];
  const sessions: Row[] = [];
  const enrollments: Row[] = [];
  const attendances: Row[] = [];

  defs.forEach((m, i) => {
    const id = m.key === "robotik" ? LIVE_MODULE_ID : `gast-modul-${m.key}`;
    const days: string[] = [];
    if (m.onceOffset !== undefined) {
      let d = addDays(today, m.onceOffset);
      if (d < year.startDate) d = year.startDate;
      days.push(d);
    } else {
      const dow = m.weekday === "today" ? todayDow : m.weekday!;
      let d = semStart;
      while (weekday(d) !== dow) d = addDays(d, 1);
      for (; d <= semEnd; d = addDays(d, 7)) {
        const md = d.slice(5);
        if (md >= "12-23" || md <= "01-06") continue; // Weihnachtsferien
        // Live-Modul startet heute (Live-Termin kommt aus ensureLiveSession): So erzeugen Gäste, die sich
        // jetzt anmelden, keine Liste offener Anwesenheiten von früheren Terminen.
        if (m.weekday === "today" && d <= today) continue;
        days.push(d);
      }
    }
    modules.push({
      id,
      number: i + 1,
      school_year_id: YEAR_ID,
      teacher_id: m.teacher,
      co_teacher_id: null,
      title: m.title,
      category: m.category,
      description: m.description,
      partner: m.partner ?? null,
      contact: null,
      location: m.location,
      start_date: m.onceOffset !== undefined ? days[0]! : m.weekday === "today" ? today : semStart,
      end_date: m.onceOffset !== undefined ? days[0]! : semEnd,
      schedule: m.onceOffset !== undefined ? "ONCE" : "WEEKLY",
      min_participants: Math.min(6, m.max),
      max_participants: m.max,
      cost_cents: null,
      registration_start: null,
      registration_end: null,
      grades: null,
    });
    for (const s of m.students) enrollments.push({ id: `gast-e-${m.key}-${s}`, student_id: students[s]!.id, module_id: id });
    days.forEach((d, k) => {
      const sid = `gast-t-${m.key}-${k}`;
      const startsAt = zonedToUtc(d, m.time).getTime();
      sessions.push({ id: sid, module_id: id, starts_at: startsAt, duration_minutes: m.minutes });
      if (startsAt + m.minutes * 60000 > now) return; // Anwesenheit nur für vergangene Termine
      for (const s of m.students) attendances.push({ session_id: sid, student_id: students[s]!.id, present: random() < 0.9 ? 1 : 0 });
    });
  });

  await d1.batch([
    d1.prepare("DELETE FROM class_lessons"),
    d1.prepare("DELETE FROM attendances"),
    d1.prepare("DELETE FROM enrollments"),
    d1.prepare("DELETE FROM sessions"),
    d1.prepare("DELETE FROM modules"),
    d1.prepare("DELETE FROM school_years"),
    d1.prepare("DELETE FROM users"),
  ]);
  await runBatches(d1, [
    ...inserts(d1, "school_years", [
      {
        id: YEAR_ID,
        name: year.name,
        start_date: year.startDate,
        end_date: year.endDate,
        target_hours: 175,
        max_parallel_modules: 4,
        semester2_start: year.semester2Start,
        classes: CLASSES.join("\n"),
        active: 1,
      },
    ]),
    ...inserts(d1, "users", users),
    ...inserts(d1, "modules", modules),
    ...inserts(d1, "sessions", sessions),
    ...inserts(d1, "enrollments", enrollments),
    ...inserts(d1, "attendances", attendances),
    ...inserts(d1, "class_lessons", lessons),
    setMeta(d1, "seeded_at", String(now)),
    setMeta(d1, "world_version", WORLD_VERSION),
  ]);
  await ensureLiveSession(d1, now);
}

/** Im Live-Modul läuft immer gerade ein Termin (wird bei Bedarf angelegt). */
export async function ensureLiveSession(d1: D1Database, now = Date.now()) {
  const running = await d1
    .prepare("SELECT 1 AS ok FROM sessions WHERE module_id = ? AND starts_at <= ? AND starts_at + duration_minutes * 60000 >= ? LIMIT 1")
    .bind(LIVE_MODULE_ID, now + 15 * 60000, now + 30 * 60000)
    .first();
  if (running) return;
  const exists = await d1.prepare("SELECT 1 AS ok FROM modules WHERE id = ?").bind(LIVE_MODULE_ID).first();
  if (!exists) return;
  // Beginn vor 15 Minuten (auf 5 Minuten gerundet), Dauer 2 Stunden.
  const start = Math.floor((now - 15 * 60000) / 300000) * 300000;
  await d1
    .prepare("INSERT INTO sessions (id, module_id, starts_at, duration_minutes) VALUES (?, ?, ?, ?)")
    .bind(`gast-t-live-${start}`, LIVE_MODULE_ID, start, 120)
    .run();
}

// Gäste ──────────────────────────────────────────────────────────────────────

/** Gemeinsames Testkonto der Zuschauer als Lehrperson („Test Lehrer“, Live-Modul „Robotik & Programmieren“). */
export async function guestTeacher(d1: D1Database) {
  return d1.prepare("SELECT id, login_key AS loginKey FROM users WHERE id = ?").bind(GUEST_TEACHER_ID).first<{ id: string; loginKey: string }>();
}

/**
 * Neues Schülerkonto für einen Zuschauer (Testkonto „Test Schüler 7“, Klasse 3aWF) mit etwas
 * Vorgeschichte: Erste-Hilfe-Kurs besucht (Zertifikat) und English Conversation.
 * Zum Live-Modul meldet sich der Gast selbst an.
 */
export async function createGuestStudent(d1: D1Database, now = Date.now()): Promise<{ id: string; loginKey: string }> {
  const count = (await d1.prepare("SELECT count(*) AS n FROM users WHERE id LIKE 'gast-s-%'").first<{ n: number }>())?.n ?? 0;
  if (count >= MAX_GUEST_STUDENTS) {
    // Schutz vor Missbrauch: ab hier teilen sich neue Gäste vorhandene Gastkonten.
    const reuse = await d1
      .prepare("SELECT id, login_key AS loginKey FROM users WHERE id LIKE 'gast-s-%' ORDER BY random() LIMIT 1")
      .first<{ id: string; loginKey: string }>();
    if (reuse) return reuse;
  }
  const n = count + 1;
  const id = `gast-s-${crypto.randomUUID()}`;
  const loginKey = crypto.randomUUID();
  const history = ["gast-modul-erstehilfe", "gast-modul-english"];
  const { results: past } = await d1
    .prepare(`SELECT id FROM sessions WHERE module_id IN (?, ?) AND starts_at + duration_minutes * 60000 <= ?`)
    .bind(history[0], history[1], now)
    .all<{ id: string }>();
  await runBatches(d1, [
    ...inserts(d1, "users", [
      {
        id,
        email: `test.schueler${n}@student.schule.example`,
        first_name: "Test",
        last_name: `Schüler ${n}`,
        role: "STUDENT",
        class_name: "3aWF",
        password_hash: UNUSABLE_HASH,
        login_key: loginKey,
        active: 1,
      },
    ]),
    ...inserts(
      d1,
      "enrollments",
      history.map((m) => ({ id: crypto.randomUUID(), student_id: id, module_id: m })),
    ),
    ...inserts(
      d1,
      "attendances",
      past.map((s) => ({ session_id: s.id, student_id: id, present: 1 })),
    ),
  ]);
  return { id, loginKey };
}
