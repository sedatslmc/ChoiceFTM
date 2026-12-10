/**
 * Beispieldaten für die Live-Datenbank (choiceftm-v2), damit die App gefüllt aussieht.
 * Alle neuen Datensätze haben IDs mit dem Präfix "demo-" und lassen sich so wieder entfernen.
 * Bestehende Daten bleiben unverändert (nur INSERT OR IGNORE).
 *
 *   npx tsx scripts/demo-live.ts   → .wrangler/demo/part-*.sql
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { hashPassword } from "../src/lib/auth/password";
import type { Schedule } from "../src/db/schema";
import { planSessions, sessionsOverlap } from "../src/lib/rules";
import { zonedToUtc } from "../src/lib/time";

const PASSWORD = "ChoiceFTM-Demo1";
const YEAR_ID = "31429b98-5d7c-4c18-952d-30086fafd68f";
const TEST_TEACHER = "2cf3114e-bac1-4d2a-891d-e1ff8c981d44";
const TEST_STUDENT = "bc3ab974-2ae3-4503-b985-2b52b1631ef7";
const CLASSES = ["1aWF", "2aWF", "3aWF", "4aWF", "5aWF"];
const NOW = Date.parse(process.argv[2] ?? new Date().toISOString());
const FIRST_NUMBER = 2;
/** Schulfreie Zeiten (Herbst-, Weihnachts-, Semester-, Oster-, Pfingstferien, Feiertage) */
const HOLIDAYS: [string, string][] = [
  ["2026-10-26", "2026-11-02"], ["2026-12-08", "2026-12-08"], ["2026-12-24", "2027-01-06"], ["2027-02-08", "2027-02-13"],
  ["2027-03-20", "2027-03-29"], ["2027-05-06", "2027-05-06"], ["2027-05-15", "2027-05-17"], ["2027-05-27", "2027-05-27"],
];

// Deterministischer Zufall
let seed = 20261210;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = <T>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
};

type V = string | number | boolean | null;
const RAW = "\u0000raw:";
const q = (v: V) => (typeof v === "string" && v.startsWith(RAW) ? v.slice(RAW.length) : v === null ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : `'${v.replace(/'/g, "''")}'`);
const ascii = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
const rows: Record<string, Record<string, V>[]> = { users: [], modules: [], sessions: [], enrollments: [], attendances: [] };

async function main() {
  const hash = await hashPassword(PASSWORD);
  const user = (id: string, first: string, last: string, role: string, email: string, cls: string | null) =>
    rows.users!.push({ id, email, first_name: first, last_name: last, role, class_name: cls, password_hash: "", login_key: id });

  // Lehrpersonen
  const T: Record<string, string> = { test: TEST_TEACHER };
  for (const [key, first, last] of [
    ["fink", "Martin", "Fink"], ["lechner", "Sabine", "Lechner"], ["berger", "Thomas", "Berger"], ["wolf", "Katharina", "Wolf"],
    ["brunner", "Michael", "Brunner"], ["schwarz", "Julia", "Schwarz"], ["winkler", "Florian", "Winkler"], ["egger", "Petra", "Egger"],
  ] as const) {
    T[key] = `demo-t-${key}`;
    user(T[key]!, first, last, "TEACHER", `${ascii(first)}.${ascii(last)}@htldornbirn.at`, null);
  }

  // Schüler: 20 pro Klasse
  const FIRST = ["Lena", "Jonas", "Mia", "Elias", "Emma", "Noah", "Hannah", "Paul", "Lea", "Felix", "Sophie", "David", "Anna", "Luca", "Marie", "Ben", "Laura", "Leon", "Sarah", "Tobias", "Julia", "Simon", "Valentina", "Jakob", "Nina", "Lukas", "Selina", "Fabian", "Amelie", "Samuel", "Clara", "Matteo", "Johanna", "Raphael", "Emily", "Moritz", "Lara", "Niklas", "Katharina", "Florian", "Theresa", "Maximilian", "Elena", "Dominik", "Leonie", "Jan", "Alina", "Sebastian", "Magdalena", "Elif", "Can", "Ayşe", "Luka", "Ana", "Milan", "Ella", "Adrian", "Zoe", "Marcel", "Isabella"];
  const LAST = ["Huber", "Gruber", "Wagner", "Bauer", "Pichler", "Steiner", "Moser", "Mayer", "Hofer", "Leitner", "Berger", "Fuchs", "Eder", "Fischer", "Schmid", "Winkler", "Weber", "Schwarz", "Maier", "Schneider", "Reiter", "Mayr", "Schmidt", "Wimmer", "Egger", "Brunner", "Lang", "Baumgartner", "Auer", "Binder", "Lechner", "Wolf", "Wallner", "Aigner", "Ebner", "Koller", "Lehner", "Haas", "Schuster", "Heilig", "Yilmaz", "Kaya", "Novak", "Horvat", "Kovačević"].filter((l) => !["Berger", "Schwarz", "Winkler", "Egger", "Brunner", "Lechner", "Wolf"].includes(l));
  const students: string[] = [];
  const used = new Set<string>();
  CLASSES.forEach((cls, c) => {
    for (let i = 0; i < 20; i++) {
      let first: string, last: string, email: string;
      do {
        first = FIRST[Math.floor(rnd() * FIRST.length)]!;
        last = LAST[Math.floor(rnd() * LAST.length)]!;
        email = `${ascii(first).replace("ş", "s")}.${ascii(last).replace("č", "c").replace("ć", "c")}@student.htldornbirn.at`;
      } while (used.has(email));
      used.add(email);
      const id = `demo-s-${c + 1}-${String(i + 1).padStart(2, "0")}`;
      user(id, first, last, "STUDENT", email, cls);
      students.push(id);
    }
  });

  // Module
  type M = { key: string; title: string; desc: string; teacher: string; co?: string; schedule: Schedule; start: string; end?: string; dates?: string[]; time: string; dur: number; min: number; max: number; location: string; partner?: string; contact?: string; cost?: number; reg?: [string, string]; fill?: number; openLast?: boolean };
  const MODS: M[] = [
    { key: "robotik", title: "Robotik und Programmieren", desc: "Wir bauen und programmieren Roboter mit LEGO Spike und Arduino. Am Ende tritt jedes Team in einem kleinen Wettbewerb an.", teacher: "test", schedule: "WEEKLY", start: "2026-09-21", end: "2027-02-01", time: "14:00", dur: 90, min: 5, max: 12, location: "Informatiksaal", fill: 1 },
    { key: "erstehilfe", title: "Erste Hilfe Grundkurs", desc: "16-stündiger Grundkurs: Notruf, stabile Seitenlage, Wiederbelebung und Defibrillator. Mit Teilnahmebestätigung des Roten Kreuzes.", teacher: "fink", co: "test", schedule: "WEEKLY", start: "2026-10-07", end: "2026-11-25", time: "15:00", dur: 120, min: 6, max: 16, location: "Rotkreuz-Haus Dornbirn", partner: "Rotes Kreuz", contact: "Kursbüro Rotes Kreuz", cost: 1500, fill: 1 },
    { key: "chor", title: "Schulchor", desc: "Gemeinsam singen, von Pop bis Klassik. Auftritte beim Adventkonzert und beim Schulschluss.", teacher: "lechner", schedule: "WEEKLY", start: "2026-09-21", end: "2027-02-01", time: "14:30", dur: 60, min: 6, max: 30, location: "Musiksaal", fill: 0.6 },
    { key: "fussball", title: "Fußball-AG", desc: "Training für alle, die gerne kicken. Wir nehmen am Schulcup im Frühjahr teil.", teacher: "brunner", schedule: "WEEKLY", start: "2026-09-22", end: "2027-02-02", time: "15:30", dur: 90, min: 8, max: 26, location: "Turnhalle", fill: 1 },
    { key: "bewerbung", title: "Bewerbungstraining", desc: "Lebenslauf, Motivationsschreiben und ein Probe-Bewerbungsgespräch mit Feedback.", teacher: "wolf", schedule: "CUSTOM", start: "2026-10-15", dates: ["2026-10-15", "2026-10-22", "2026-11-05"], time: "13:30", dur: 120, min: 6, max: 18, location: "R204", partner: "Jugendcoaching", contact: "jugendcoaching@example.at", fill: 0.9 },
    { key: "schach", title: "Schach für Fortgeschrittene", desc: "Eröffnungen, Taktik und Endspiele. Jede Woche ein kurzes Turnier.", teacher: "winkler", schedule: "WEEKLY", start: "2026-09-24", end: "2027-01-28", time: "14:00", dur: 90, min: 6, max: 16, location: "Bibliothek", fill: 0.12 },
    { key: "3d", title: "3D-Druck und CAD", desc: "Vom Entwurf in Fusion 360 bis zum fertigen Teil aus dem 3D-Drucker. Materialbeitrag für Filament.", teacher: "berger", schedule: "WEEKLY", start: "2026-09-30", end: "2027-01-27", time: "13:30", dur: 120, min: 4, max: 10, location: "Werkstätte 2", cost: 2000, fill: 1 },
    { key: "debating", title: "English Debating Club", desc: "Debattieren auf Englisch nach dem British-Parliamentary-Format. Gut für Matura und Selbstvertrauen.", teacher: "schwarz", schedule: "WEEKLY", start: "2026-10-01", end: "2027-01-28", time: "16:00", dur: 60, min: 6, max: 18, location: "R112", fill: 0.8 },
    { key: "volleyball", title: "Volleyball", desc: "Technik und Spielpraxis für Anfänger und Fortgeschrittene.", teacher: "brunner", schedule: "WEEKLY", start: "2026-09-23", end: "2027-01-27", time: "17:00", dur: 90, min: 8, max: 30, location: "Turnhalle", fill: 0.9, openLast: true },
    { key: "theater", title: "Theater-AG", desc: "Wir proben ein eigenes Stück, das im Juni in der Aula aufgeführt wird.", teacher: "egger", schedule: "WEEKLY", start: "2026-10-02", end: "2027-01-29", time: "13:00", dur: 120, min: 6, max: 24, location: "Aula", fill: 0.8, openLast: true },
    { key: "exkursion", title: "Exkursion Wasserkraftwerk", desc: "Ganztägige Exkursion zu einem Pumpspeicherkraftwerk mit Führung durch die Anlage.", teacher: "berger", schedule: "ONCE", start: "2026-11-13", time: "08:00", dur: 360, min: 10, max: 50, location: "Treffpunkt Haupteingang", cost: 1200, fill: 0.9 },
    { key: "ski", title: "Skikurs", desc: "Drei Tage Skifahren und Snowboarden für alle Könnensstufen. Liftkarte und Busfahrt inklusive.", teacher: "fink", schedule: "CUSTOM", start: "2027-01-25", dates: ["2027-01-25", "2027-01-26", "2027-01-27"], time: "08:00", dur: 480, min: 10, max: 40, location: "Treffpunkt Busparkplatz", cost: 18000, reg: ["2027-01-07T08:00", "2027-01-18T18:00"], fill: 0 },
    { key: "ctf", title: "Cybersecurity: Capture the Flag", desc: "Wir lösen Hacking-Rätsel (Web, Krypto, Forensik) und nehmen an einem Online-CTF teil.", teacher: "test", co: "winkler", schedule: "WEEKLY", start: "2026-11-06", end: "2027-01-29", time: "15:30", dur: 120, min: 5, max: 15, location: "R171", fill: 1 },
    // 2. Semester
    { key: "foto", title: "Fotografie", desc: "Bildgestaltung, Licht und Bildbearbeitung. Abschluss mit einer kleinen Ausstellung.", teacher: "lechner", schedule: "WEEKLY", start: "2027-02-17", end: "2027-05-26", time: "13:00", dur: 90, min: 4, max: 12, location: "R015", fill: 0.6 },
    { key: "web", title: "Web-Entwicklung mit Next.js", desc: "Wir bauen eine eigene Web-App mit React und Next.js und stellen sie online.", teacher: "test", schedule: "WEEKLY", start: "2027-02-16", end: "2027-06-08", time: "14:00", dur: 90, min: 5, max: 16, location: "Informatiksaal", fill: 0.7 },
    { key: "klettern", title: "Klettern", desc: "Sichern, Knoten und Klettertechnik in der Kletterhalle.", teacher: "brunner", schedule: "WEEKLY", start: "2027-03-04", end: "2027-05-27", time: "15:00", dur: 120, min: 6, max: 12, location: "Kletterhalle", partner: "Alpenverein", contact: "jugend@alpenverein.example", cost: 4000, fill: 0.5 },
    { key: "ehauffr", title: "Erste Hilfe Auffrischung", desc: "Kurze Auffrischung für alle, die den Grundkurs schon gemacht haben.", teacher: "fink", schedule: "CUSTOM", start: "2027-04-14", dates: ["2027-04-14", "2027-04-21"], time: "15:00", dur: 120, min: 6, max: 16, location: "Rotkreuz-Haus Dornbirn", partner: "Rotes Kreuz", fill: 0.3 },
    { key: "musical", title: "Musical-Projekt", desc: "Schauspiel, Gesang und Bühnenbau für das große Musical zum Schulschluss.", teacher: "egger", co: "lechner", schedule: "WEEKLY", start: "2027-02-19", end: "2027-06-04", time: "13:00", dur: 120, min: 8, max: 25, location: "Aula", fill: 0.4 },
    { key: "sporttag", title: "Schulsporttag", desc: "Großer Sporttag für alle Klassen mit Stationen, Turnieren und Siegerehrung.", teacher: "test", schedule: "ONCE", start: "2027-06-18", time: "08:00", dur: 300, min: 50, max: 400, location: "Sportplatz", fill: 0.3 },
  ];

  type Sess = { id: string; startsAt: number; durationMinutes: number };
  const modSessions: Record<string, Sess[]> = {};
  const enrolled: Record<string, string[]> = {};
  const byStudent: Record<string, string[]> = {};
  const mid = (key: string) => `demo-m-${key}`;

  MODS.forEach((m, i) => {
    const starts = planSessions({ schedule: m.schedule, startDate: m.start, endDate: m.end ?? m.start, dates: m.dates, time: m.time, durationMinutes: m.dur }).filter(
      (d) => !HOLIDAYS.some(([a, b]) => { const day = d.toISOString().slice(0, 10); return day >= a && day <= b; }),
    );
    const lastDay = m.dates ? m.dates[m.dates.length - 1]! : (m.end ?? m.start);
    rows.modules!.push({
      id: mid(m.key), number: FIRST_NUMBER + i, school_year_id: YEAR_ID, teacher_id: T[m.teacher]!, co_teacher_id: m.co ? T[m.co]! : null,
      title: m.title, description: m.desc, partner: m.partner ?? null, contact: m.contact ?? null, location: m.location,
      start_date: m.start, end_date: lastDay, schedule: m.schedule, min_participants: m.min, max_participants: m.max, cost_cents: m.cost ?? null,
      registration_start: m.reg ? zonedToUtc(m.reg[0].slice(0, 10), m.reg[0].slice(11)).getTime() : null,
      registration_end: m.reg ? zonedToUtc(m.reg[1].slice(0, 10), m.reg[1].slice(11)).getTime() : null,
      created_at: Date.parse(m.start) - 21 * 86400000,
    });
    modSessions[m.key] = starts.map((d, j) => ({ id: `${mid(m.key)}-s${String(j + 1).padStart(2, "0")}`, startsAt: d.getTime(), durationMinutes: m.dur }));
    for (const s of modSessions[m.key]!) rows.sessions!.push({ id: s.id, module_id: mid(m.key), starts_at: s.startsAt, duration_minutes: s.durationMinutes });
    enrolled[m.key] = [];
  });

  const clash = (student: string, key: string) =>
    (byStudent[student] ?? []).some((k) => modSessions[k]!.some((a) => modSessions[key]!.some((b) => sessionsOverlap(a, b))));
  const enroll = (student: string, key: string, force = false) => {
    const m = MODS.find((x) => x.key === key)!;
    if (enrolled[key]!.includes(student) || enrolled[key]!.length >= m.max) return false;
    if (!force && clash(student, key)) return false;
    enrolled[key]!.push(student);
    (byStudent[student] ??= []).push(key);
    return true;
  };

  // Test-Schüler: gefüllter Stundenplan
  for (const k of ["robotik", "erstehilfe", "schach", "exkursion", "web"]) enroll(TEST_STUDENT, k, true);

  // Zufällige Wahl: 1. Semester 1–3 Module, 2. Semester 0–2 (Anmeldung läuft noch)
  const sem1 = MODS.filter((m) => m.start < "2027-02-10" && (m.fill ?? 0) > 0);
  const sem2 = MODS.filter((m) => m.start >= "2027-02-10" && (m.fill ?? 0) > 0);
  for (const s of shuffle(students)) {
    const want1 = 1 + Math.floor(rnd() * 3);
    let got = 0;
    for (const m of shuffle(sem1)) if (got < want1 && rnd() < (m.fill ?? 1) && enroll(s, m.key)) got++;
    const want2 = Math.floor(rnd() * 3);
    got = 0;
    for (const m of shuffle(sem2)) if (got < want2 && rnd() < (m.fill ?? 1) && enroll(s, m.key)) got++;
  }

  // Anmeldungen und Anwesenheit
  const reliability: Record<string, number> = {};
  for (const s of students) {
    const r = rnd();
    reliability[s] = r < 0.08 ? 0.5 : r < 0.2 ? 0.75 : 0.95;
  }
  reliability[TEST_STUDENT] = 1;
  const skip: string[] = [];
  for (const m of MODS) {
    const sessions = modSessions[m.key]!;
    for (const s of enrolled[m.key]!) rows.enrollments!.push({ id: `demo-e-${m.key}-${s}`, student_id: s, module_id: mid(m.key) });
    const past = sessions.filter((x) => x.startsAt + x.durationMinutes * 60000 < NOW);
    if (m.openLast && past.length) skip.push(past[past.length - 1]!.id);
  }
  // Anwesenheit direkt in der Datenbank erzeugen (hält das SQL klein): vergangene Termine,
  // die meisten Schüler fast immer da, einige öfter abwesend (gelbe/rote Ampel)
  const ids = (r: number) => Object.entries(reliability).filter(([, v]) => v === r).map(([k]) => q(k)).join(",");
  const attendanceSql = `INSERT OR IGNORE INTO attendances (session_id, student_id, present, recorded_at)
SELECT s.id, e.student_id,
  CASE WHEN e.student_id IN (${q(TEST_STUDENT)}) THEN 1
       WHEN e.student_id IN (${ids(0.5)}) THEN abs(random()) % 100 < 50
       WHEN e.student_id IN (${ids(0.75)}) THEN abs(random()) % 100 < 75
       ELSE abs(random()) % 100 < 95 END,
  s.starts_at + 900000
FROM sessions s JOIN enrollments e ON e.module_id = s.module_id
WHERE s.module_id LIKE 'demo-m-%' AND s.starts_at + s.duration_minutes * 60000 < ${NOW} AND s.id NOT IN (${skip.map(q).join(",")});\n`;

  // SQL in Teilen (D1-Limit ~100 KB pro Anfrage)
  mkdirSync(".wrangler/demo", { recursive: true });
  const parts: string[] = [];
  let cur = "";
  const enr = rows.enrollments!;
  rows.enrollments = [];
  const enrollmentSql = `INSERT OR IGNORE INTO enrollments (id, student_id, module_id)
SELECT 'demo-e-' || column1 || '-' || column2, column2, 'demo-m-' || column1 FROM (VALUES ${enr.map((r) => `(${q(String(r.module_id).slice(7))},${q(r.student_id!)})`).join(",")});\n`;
  const userSql = `UPDATE users SET password_hash = ${q(hash)}, login_key = lower(hex(randomblob(16))) WHERE id LIKE 'demo-%' AND password_hash = '';\n`;
  for (const [table, list] of Object.entries(rows)) {
    for (let i = 0; i < list.length; i += 40) {
      const chunk = list.slice(i, i + 40);
      const cols = Object.keys(chunk[0]!);
      const stmt = `INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES\n${chunk.map((r) => `(${cols.map((c) => q(r[c]!)).join(", ")})`).join(",\n")};\n`;
      if (cur.length + stmt.length > 80_000) {
        parts.push(cur);
        cur = "";
      }
      cur += stmt;
    }
  }
  cur += userSql + enrollmentSql + attendanceSql;
  parts.push(cur);
  parts.forEach((p, i) => writeFileSync(`.wrangler/demo/part-${i + 1}.sql`, p));
  console.log(Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.length])), `${parts.length} Teile`);
  console.log(Object.fromEntries(MODS.map((m) => [m.title, `${enrolled[m.key]!.length}/${m.max}`])));
  const counts = students.map((s) => (byStudent[s] ?? []).length);
  console.log("Module pro Schüler:", Math.min(...counts), "–", Math.max(...counts));
}

main();
