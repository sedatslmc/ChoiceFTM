/**
 * Demodaten für die lokale Entwicklung und die End-to-End-Tests.
 *
 *   npm run db:seed:local    → lokale Datenbank (.wrangler)
 *
 * Alle Demo-Konten verwenden das Passwort DEMO_PASSWORD. Idempotent (INSERT OR IGNORE).
 * Nicht auf der echten Datenbank ausführen.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { hashPassword } from "../src/lib/auth/password";
import { planSessions } from "../src/lib/rules";
import { cohortOf } from "../src/lib/classes";
import { addDays, utcToZoned } from "../src/lib/time";
import { DEMO_TEACHER_NAMES, generateTimetables, teachersNeeded } from "../src/lib/demo-timetable";

export const DEMO_PASSWORD = "ChoiceFTM-Demo1";
const OUT = ".wrangler/seed.sql";

const FIRST = ["Lena", "Jonas", "Mia", "Elias", "Emma", "Noah", "Hannah", "Paul", "Lea", "Felix", "Sophie", "David", "Anna", "Luca", "Marie", "Ben", "Laura", "Leon", "Sarah", "Tobias"];
const LAST = ["Huber", "Gruber", "Wagner", "Müller", "Bauer", "Pichler", "Steiner", "Moser", "Mayer", "Hofer"];

const q = (v: string | number | boolean | null) =>
  v === null ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : `'${v.replace(/'/g, "''")}'`;
const insert = (table: string, row: Record<string, string | number | boolean | null>) =>
  `INSERT OR IGNORE INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(q).join(", ")});`;
const sid = (name: string) => `seed-${name}`;

async function main() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = Date.now();
  const today = utcToZoned(new Date(now)).day;
  const out: string[] = [];
  const user = (key: string, email: string, firstName: string, lastName: string, role: string, className: string | null = null) =>
    out.push(insert("users", { id: sid(key), email, first_name: firstName, last_name: lastName, role, class_name: className, password_hash: passwordHash, login_key: crypto.randomUUID(), active: true, created_at: now }));

  // Schuljahr rund um heute (2. Semester ab Mitte)
  out.push(
    insert("school_years", {
      id: sid("year"), name: "Demo-Schuljahr", start_date: addDays(today, -60), end_date: addDays(today, 240), target_hours: 175, classes: "3a\n3b\n3c\n3d\n3e\n4a\n4b\n4c\n4d\n4e\n5a\n5b\n5c\n5d\n5e", active: true,
    }),
  );

  // Vorjahr als Historie (nicht aktiv) mit abgeschlossenen Modulen
  out.push(
    insert("school_years", {
      id: sid("year-prev"), name: "Demo-Vorjahr", start_date: addDays(today, -425), end_date: addDays(today, -70), target_hours: 175, classes: "3a\n3b\n3c\n3d\n3e\n4a\n4b\n4c\n4d\n4e\n5a\n5b\n5c\n5d\n5e", active: false,
    }),
  );

  user("admin", "admin@choiceftm.local", "Andrea", "Admin", "ADMIN");
  user("teacher", "lehrer@choiceftm.local", "Thomas", "Lehrer", "TEACHER");
  user("teacher2", "k.berger@choiceftm.local", "Katharina", "Berger", "TEACHER");
  user("teacher3", "s.winkler@choiceftm.local", "Sabine", "Winkler", "TEACHER");
  // Thomas Lehrer ist Klassenvorstand der 4a (Reiter „Meine Klasse“)
  out.push(insert("class_heads", { class_name: "4a", teacher_id: sid("teacher") }));
  const CLASSES = ["4a", "3b", "3a"];
  const students: string[] = [];
  for (let i = 0; i < 20; i++) {
    const key = `student-${i}`;
    const email = i === 0 ? "schueler@choiceftm.local" : `${FIRST[i]!.toLowerCase()}.${LAST[i % 10]!.toLowerCase()}@choiceftm.local`.replace("ü", "ue");
    user(key, email, i === 0 ? "Sam" : FIRST[i]!, i === 0 ? "Schüler" : LAST[i % 10]!, "STUDENT", CLASSES[i % 3]!);
    // Klassenhistorie: 4a war im Vorjahr die 3a, die 3. Klassen sind neu an der Schule
    // Jahrgang bleibt beim Aufsteigen gleich (3a im Vorjahr und 4a heute: derselbe Jahrgang)
    const cohort = cohortOf(CLASSES[i % 3], addDays(today, 240));
    out.push(insert("class_history", { student_id: sid(key), school_year_id: sid("year"), class_name: CLASSES[i % 3]!, cohort }));
    if (CLASSES[i % 3] === "4a") out.push(insert("class_history", { student_id: sid(key), school_year_id: sid("year-prev"), class_name: "3a", cohort }));
    students.push(sid(key));
  }

  type SeedModule = {
    key: string; title: string; teacher: string; coTeacher?: string; category: string; start: number; end: number; time: string; dur: number; max: number;
    partner: string | null; members: number; location: string; description?: string;
    /** Feste Teilnehmer (Index in `students`) statt der Standardauswahl */
    memberIdx?: number[];
    /** Alle 14 Tage statt wöchentlich */
    biweekly?: boolean;
    year?: string;
  };
  const modules: SeedModule[] = [
    { key: "fussball", title: "Fußball-AG", teacher: "teacher", category: "SPORT", start: -56, end: 120, time: "14:00", dur: 90, max: 22, partner: null, members: 14, location: "Turnhalle" },
    { key: "erstehilfe", title: "Erste Hilfe Grundkurs", teacher: "teacher2", coTeacher: "teacher", category: "GESUNDHEIT", start: -42, end: -14, time: "15:00", dur: 120, max: 16, partner: "Rotes Kreuz", members: 8, location: "Rotkreuz-Haus" },
    { key: "robotik", title: "Robotik und Programmieren", teacher: "teacher", category: "TECHNIK", start: 7, end: 180, time: "15:45", dur: 90, max: 12, partner: null, members: 4, location: "Informatikraum" },
    { key: "theater", title: "Schultheater", teacher: "teacher2", category: "KREATIV", start: -30, end: 150, time: "16:00", dur: 120, max: 6, partner: null, members: 6, location: "Aula" },
    // Gleicher Wochentag wie die Fußball-AG und zeitlich überlappend → zeigt die Zeitüberschneidung
    { key: "chor", title: "Schulchor", teacher: "teacher2", category: "KREATIV", start: 7, end: 150, time: "14:30", dur: 60, max: 20, partner: null, members: 0, location: "Musiksaal" },
    // Nachhilfe (ein Semester, Mittagspause, andere Wochentage als die Fußball-AG)
    { key: "nh-mathe", title: "Nachhilfe Mathematik", teacher: "teacher", category: "NACHHILFE", start: -54, end: 84, time: "13:10", dur: 50, max: 12, partner: null, members: 6, memberIdx: [3, 6, 9, 12, 15, 18], location: "R105",
      description: "Gleichungen, Funktionen und Prozentrechnung: Wir üben gezielt den aktuellen Schularbeitsstoff in kleinen Gruppen." },
    { key: "nh-deutsch", title: "Nachhilfe Deutsch", teacher: "teacher3", category: "NACHHILFE", start: -53, end: 84, time: "13:10", dur: 50, max: 12, partner: null, members: 5, memberIdx: [2, 5, 8, 11, 14], location: "R106",
      description: "Rechtschreibung, Grammatik und Textsorten für die Schularbeit (Erörterung, Kommentar, Zusammenfassung)." },
    { key: "nh-englisch", title: "Nachhilfe Englisch", teacher: "teacher3", category: "NACHHILFE", start: -55, end: 84, time: "13:10", dur: 50, max: 12, partner: null, members: 6, memberIdx: [0, 4, 7, 10, 13, 16], location: "R107",
      description: "Grammar, vocabulary and writing: Wir bereiten Schularbeiten vor und üben Sprechen in kleinen Gruppen." },
    { key: "eh-kurs", title: "Erste-Hilfe-Kurs (16 h)", teacher: "teacher2", category: "GESUNDHEIT", start: 98, end: 196, time: "14:00", dur: 120, max: 16, partner: "Rotes Kreuz", members: 0, biweekly: true, location: "Rotkreuz-Haus",
      description: "16-stündiger Erste-Hilfe-Kurs des Roten Kreuzes, alle zwei Wochen über das 2. Semester: Notruf, stabile Seitenlage, Wiederbelebung und Defibrillator. Mit Teilnahmebestätigung." },
    // Vorjahr: abgeschlossene Module von Sam Schüler → Zertifikate und Kurzbestätigungen
    { key: "vj-nh-mathe", year: "year-prev", title: "Nachhilfe Mathematik", teacher: "teacher", category: "NACHHILFE", start: -411, end: -250, time: "13:10", dur: 50, max: 12, partner: null, members: 6, memberIdx: [0, 3, 6, 9, 12, 15], location: "R105",
      description: "Gleichungen, Funktionen und Prozentrechnung im kleinen Kreis." },
    { key: "vj-eh-kurs", year: "year-prev", title: "Erste-Hilfe-Kurs (16 h)", teacher: "teacher2", category: "GESUNDHEIT", start: -230, end: -132, time: "14:00", dur: 120, max: 16, partner: "Rotes Kreuz", members: 7, memberIdx: [0, 3, 6, 9, 12, 15, 18], biweekly: true, location: "Rotkreuz-Haus",
      description: "16-stündiger Erste-Hilfe-Kurs des Roten Kreuzes mit Teilnahmebestätigung." },
  ];
  /** Tage bis zum nächsten Schultag (Mo–Fr): Demo-Termine liegen nie am Wochenende. */
  const toWeekday = (offset: number) => {
    const dow = new Date(`${addDays(today, offset)}T12:00:00Z`).getUTCDay();
    return dow === 6 ? 2 : dow === 0 ? 1 : 0;
  };
  modules.forEach((m0, index) => {
    const m = { ...m0, start: m0.start + toWeekday(m0.start) };
    const id = sid(`module-${m.key}`);
    out.push(
      insert("modules", {
        id, number: index + 1, school_year_id: sid(m.year ?? "year"), teacher_id: sid(m.teacher),
        co_teacher_id: m.coTeacher ? sid(m.coTeacher) : null, title: m.title, category: m.category,
        description: m.description ?? `${m.title}: Demomodul für ChoiceFTM.`, partner: m.partner, contact: m.partner ? "kurse@rotes-kreuz.example" : null,
        location: m.location, start_date: addDays(today, m.start), end_date: addDays(today, m.end), schedule: m.biweekly ? "CUSTOM" : "WEEKLY",
        min_participants: m.category === "NACHHILFE" ? 3 : 6, max_participants: m.max, cost_cents: m.partner ? 1500 : null, created_at: now,
      }),
    );
    const dates: string[] = [];
    if (m.biweekly) for (let d = m.start; d <= m.end; d += 14) dates.push(addDays(today, d));
    const starts = planSessions({
      schedule: m.biweekly ? "CUSTOM" : "WEEKLY", startDate: addDays(today, m.start), endDate: addDays(today, m.end), time: m.time, durationMinutes: m.dur, dates,
    });
    const members = m.memberIdx ? m.memberIdx.map((i) => students[i]!) : students.slice(index, index + m.members);
    for (const s of members) out.push(insert("enrollments", { id: `${id}-${s}`, student_id: s, module_id: id, created_at: now }));
    // Der eigene Live-Termin der Fußball-AG (unten) ersetzt einen regulären, der gerade ebenfalls liefe;
    // sonst zeigt die Live-Ansicht mittwochs am Nachmittag zwei Termine gleichzeitig.
    const replaced = (start: Date) => m.key === "fussball" && Math.abs(start.getTime() - now) < 3 * 3600000;
    // Fällt dadurch der heutige Termin weg, bleibt der davor ohne Anwesenheit (offene Kontrolle für die Lehrperson).
    const keepOpen = starts.some(replaced) ? starts.filter((st) => st.getTime() < now && !replaced(st)).at(-1) : undefined;
    starts.forEach((start, i) => {
      if (replaced(start)) return;
      const sessionId = `${id}-s${i}`;
      out.push(insert("sessions", { id: sessionId, module_id: id, starts_at: start.getTime(), duration_minutes: m.dur }));
      // Vergangene Termine erfassen, außer dem letzten (offene Kontrolle für das Dashboard)
      if (start.getTime() < now - 7 * 86400000 && start !== keepOpen)
        members.forEach((s, j) => {
          // Sam Schüler (Index 0) fehlt in Nachhilfe und Erste Hilfe nur selten → Zertifikate im Vorjahr
          const present = m.memberIdx && s === students[0] ? i % 9 !== 4 : (i + j) % (j % 4 === 3 ? 2 : 7) !== 0; // einige fehlen öfter → gelbe/rote Ampel
          out.push(insert("attendances", { session_id: sessionId, student_id: s, present, recorded_at: now }));
        });
    });
  });

  // Normaler Unterricht: jede Klasse ihr eigener Stundenplan mit Fach und Lehrperson, Freitagnachmittag frei.
  // Dafür braucht es mehr Lehrpersonen als die drei oben (Kolleginnen und Kollegen ohne Wahlmodul).
  const ALL_CLASSES = ["3a", "3b", "3c", "3d", "3e", "4a", "4b", "4c", "4d", "4e", "5a", "5b", "5c", "5d", "5e"];
  const staff = [sid("teacher"), sid("teacher2"), sid("teacher3")];
  DEMO_TEACHER_NAMES.slice(0, teachersNeeded(ALL_CLASSES.length) - staff.length).forEach(([first, last], i) => {
    const key = `kollegium-${i}`;
    user(key, `${first.toLowerCase()}.${last.toLowerCase()}@choiceftm.local`.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"), first, last, "TEACHER");
    staff.push(sid(key));
  });
  generateTimetables(ALL_CLASSES, staff).forEach((l, i) =>
    out.push(
      insert("class_lessons", {
        id: `${sid("lesson")}-${i}`, school_year_id: sid("year"), class_name: l.className, weekday: l.weekday,
        starts_at: l.startsAt, ends_at: l.endsAt, subject: l.subject, teacher_id: l.teacherId,
      }),
    ),
  );

  // Ein gerade laufender Termin der Fußball-AG, damit die Live-Ansicht der Lehrperson zu sehen ist
  out.push(insert("sessions", { id: sid("module-fussball-live"), module_id: sid("module-fussball"), starts_at: now - 10 * 60000, duration_minutes: 90 }));

  mkdirSync(".wrangler", { recursive: true });
  writeFileSync(OUT, out.join("\n") + "\n");
  console.log(`${out.length} Anweisungen → ${OUT} (Passwort für alle Demo-Konten: ${DEMO_PASSWORD})`);
}

main();
