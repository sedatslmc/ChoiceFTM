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
import { addDays, utcToZoned } from "../src/lib/time";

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
      id: sid("year"), name: "Demo-Schuljahr", start_date: addDays(today, -60), end_date: addDays(today, 240), target_hours: 175, classes: "3a\n3b\n4a", active: true,
    }),
  );

  user("admin", "admin@choiceftm.local", "Andrea", "Admin", "ADMIN");
  user("teacher", "lehrer@choiceftm.local", "Thomas", "Lehrer", "TEACHER");
  user("teacher2", "k.berger@choiceftm.local", "Katharina", "Berger", "TEACHER");
  const students: string[] = [];
  for (let i = 0; i < 20; i++) {
    const key = `student-${i}`;
    const email = i === 0 ? "schueler@choiceftm.local" : `${FIRST[i]!.toLowerCase()}.${LAST[i % 10]!.toLowerCase()}@choiceftm.local`.replace("ü", "ue");
    user(key, email, i === 0 ? "Sam" : FIRST[i]!, i === 0 ? "Schüler" : LAST[i % 10]!, "STUDENT", ["3a", "3b", "4a"][i % 3]!);
    students.push(sid(key));
  }

  const modules = [
    { key: "fussball", title: "Fußball-AG", teacher: "teacher", start: -56, end: 120, time: "14:00", dur: 90, max: 22, partner: null, members: 14, location: "Turnhalle" },
    { key: "erstehilfe", title: "Erste Hilfe Grundkurs", teacher: "teacher2", coTeacher: "teacher", start: -42, end: -14, time: "15:00", dur: 120, max: 16, partner: "Rotes Kreuz", members: 8, location: "Rotkreuz-Haus" },
    { key: "robotik", title: "Robotik und Programmieren", teacher: "teacher", start: 7, end: 180, time: "15:45", dur: 90, max: 12, partner: null, members: 4, location: "Informatikraum" },
    { key: "theater", title: "Schultheater", teacher: "teacher2", start: -30, end: 150, time: "16:00", dur: 120, max: 6, partner: null, members: 6, location: "Aula" },
    // Gleicher Wochentag wie die Fußball-AG und zeitlich überlappend → zeigt die Zeitüberschneidung
    { key: "chor", title: "Schulchor", teacher: "teacher2", start: 7, end: 150, time: "14:30", dur: 60, max: 20, partner: null, members: 0, location: "Musiksaal" },
  ];
  modules.forEach((m, index) => {
    const id = sid(`module-${m.key}`);
    out.push(
      insert("modules", {
        id, number: index + 1, school_year_id: sid("year"), teacher_id: sid(m.teacher),
        co_teacher_id: "coTeacher" in m && m.coTeacher ? sid(m.coTeacher) : null, title: m.title,
        description: `${m.title}: Demomodul für ChoiceFTM.`, partner: m.partner, contact: m.partner ? "kurse@rotes-kreuz.example" : null,
        location: m.location, start_date: addDays(today, m.start), end_date: addDays(today, m.end), schedule: "WEEKLY",
        min_participants: 6, max_participants: m.max, cost_cents: m.partner ? 1500 : null, created_at: now,
      }),
    );
    const starts = planSessions({ schedule: "WEEKLY", startDate: addDays(today, m.start), endDate: addDays(today, m.end), time: m.time, durationMinutes: m.dur });
    const members = students.slice(index, index + m.members);
    for (const s of members) out.push(insert("enrollments", { id: `${id}-${s}`, student_id: s, module_id: id, created_at: now }));
    starts.forEach((start, i) => {
      const sessionId = `${id}-s${i}`;
      out.push(insert("sessions", { id: sessionId, module_id: id, starts_at: start.getTime(), duration_minutes: m.dur }));
      // Vergangene Termine erfassen, außer dem letzten (offene Kontrolle für das Dashboard)
      if (start.getTime() < now - 7 * 86400000)
        members.forEach((s, j) => {
          const present = (i + j) % (j % 4 === 3 ? 2 : 7) !== 0; // einige Schüler fehlen öfter → gelbe/rote Ampel
          out.push(insert("attendances", { session_id: sessionId, student_id: s, present, recorded_at: now }));
        });
    });
  });

  // Ein gerade laufender Termin der Fußball-AG, damit die Live-Ansicht der Lehrperson zu sehen ist
  out.push(insert("sessions", { id: sid("module-fussball-live"), module_id: sid("module-fussball"), starts_at: now - 10 * 60000, duration_minutes: 90 }));

  mkdirSync(".wrangler", { recursive: true });
  writeFileSync(OUT, out.join("\n") + "\n");
  console.log(`${out.length} Anweisungen → ${OUT} (Passwort für alle Demo-Konten: ${DEMO_PASSWORD})`);
}

main();
