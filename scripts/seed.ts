/**
 * Erzeugt Demo- und Testdaten als SQL für D1.
 *
 *   npm run db:seed:local    → lokale Datenbank (.wrangler)
 *   npm run db:seed:remote   → Cloudflare D1 (nur für Test-/Demo-Instanzen!)
 *
 * Alle Demo-Konten verwenden das Passwort aus DEMO_PASSWORD.
 * Das Skript ist idempotent (INSERT OR IGNORE).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { hashPassword } from "../src/lib/auth/password";
import { generateSessions, type ScheduleType } from "../src/lib/services/schedule";

const DEMO_PASSWORD = "ChoiceFTM-Demo1";
const OUT = ".wrangler/seed.sql";

const FIRST = ["Lena", "Jonas", "Mia", "Elias", "Emma", "Noah", "Hannah", "Paul", "Lea", "Felix", "Sophie", "David", "Anna", "Luca", "Marie", "Ben", "Laura", "Leon", "Sarah", "Tobias", "Emilia", "Jakob", "Clara", "Samuel", "Nina", "Moritz", "Julia", "Simon", "Valentina", "Maximilian"];
const LAST = ["Huber", "Gruber", "Wagner", "Müller", "Bauer", "Pichler", "Steiner", "Moser", "Mayer", "Hofer", "Leitner", "Berger", "Fuchs", "Eder", "Fischer", "Schmid", "Winkler", "Weber", "Schwarz", "Maier"];
const CLASSES = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b"];

const q = (v: string | number | boolean | null) =>
  v === null ? "NULL" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : `'${v.replace(/'/g, "''")}'`;

function insert(table: string, row: Record<string, string | number | boolean | null>) {
  const cols = Object.keys(row);
  return `INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((c) => q(row[c]!)).join(", ")});`;
}

// Stabile IDs, damit das Skript mehrfach ausgeführt werden kann.
const sid = (name: string) => `seed-${name}`;

async function main() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = Date.now();
  const sql: string[] = [];

  const user = (key: string, email: string, firstName: string, lastName: string, role: string) =>
    sql.push(
      insert("users", {
        id: sid(key), email, first_name: firstName, last_name: lastName, role, status: "ACTIVE",
        password_hash: passwordHash, email_verified_at: now, created_at: now, updated_at: now,
      }),
    );

  sql.push(
    insert("school_years", {
      id: sid("year-2026"), name: "2026/27", start_date: "2026-09-07", end_date: "2027-07-02",
      status: "ACTIVE", default_target_hours: 175,
    }),
  );

  const categories = [["Sport", "emerald"], ["Kreativität", "rose"], ["Technik", "sky"], ["Naturwissenschaft", "teal"], ["Sprachen", "amber"], ["Soziales", "violet"], ["Lernen & Förderung", "indigo"]];
  categories.forEach(([name, color], i) => sql.push(insert("module_categories", { id: sid(`cat-${i}`), name: name!, color: color! })));

  sql.push(insert("providers", { id: sid("provider-school"), name: "Schule", type: "INTERNAL" }));
  sql.push(insert("providers", { id: sid("provider-redcross"), name: "Rotes Kreuz", type: "EXTERNAL", contact_email: "kurse@rotes-kreuz.example" }));

  user("admin", "admin@choiceftm.local", "Andrea", "Admin", "ADMIN");
  const teachers = [["teacher", "lehrer@choiceftm.local", "Thomas", "Lehrer"], ["teacher2", "k.berger@choiceftm.local", "Katharina", "Berger"], ["teacher3", "m.wolf@choiceftm.local", "Martin", "Wolf"]];
  for (const [key, email, f, l] of teachers) {
    user(key!, email!, f!, l!, "TEACHER");
    sql.push(insert("staff_profiles", { user_id: sid(key!), is_external: false }));
  }
  user("external", "betreuer@choiceftm.local", "Eva", "Extern", "TEACHER");
  sql.push(insert("staff_profiles", { user_id: sid("external"), is_external: true, provider_id: sid("provider-redcross") }));

  user("student", "schueler@choiceftm.local", "Sam", "Schüler", "STUDENT");
  sql.push(insert("student_profiles", { user_id: sid("student"), class_name: "3a" }));

  for (let i = 0; i < 60; i++) {
    const first = FIRST[i % FIRST.length]!;
    const last = LAST[(i * 7) % LAST.length]!;
    const local = `${first}.${last}.${i}`.toLowerCase().replace(/ü/g, "ue").replace(/ö/g, "oe").replace(/ä/g, "ae");
    user(`student-${i}`, `${local}@schueler.choiceftm.local`, first, last, "STUDENT");
    sql.push(insert("student_profiles", { user_id: sid(`student-${i}`), class_name: CLASSES[i % CLASSES.length]! }));
  }

  // Demo-Module mit erzeugten Terminen (Schuljahr 2026/27)
  type DemoModule = [title: string, cat: number, schedule: ScheduleType, start: string, end: string | null, time: string, minutes: number, location: string, min: number, max: number, status: string, supervisors: string[], kind?: string, block?: string];
  const demoModules: DemoModule[] = [
    ["Basketball", 0, "WEEKLY", "2026-09-15", "2027-01-26", "14:00", 120, "Turnsaal 1", 12, 24, "OPEN", ["teacher", "teacher2"], "ELECTIVE", "BLOCK_1"],
    ["Fotografie und Bildbearbeitung", 1, "WEEKLY", "2026-09-16", "2027-01-27", "14:00", 120, "Raum 2.14", 8, 16, "OPEN", ["teacher2"], "ELECTIVE", "BLOCK_2"],
    ["Robotik mit LEGO Spike", 2, "BIWEEKLY", "2026-09-17", "2027-06-24", "13:30", 180, "EDV-Raum 1", 6, 12, "OPEN", ["teacher3"], "ELECTIVE", "BLOCK_1"],
    ["Erste Hilfe Grundkurs", 5, "ONCE", "2026-11-14", null, "08:30", 480, "Aula", 10, 30, "OPEN", ["external", "teacher"], "OTHER", "NONE"],
    ["Experimentierwerkstatt Chemie", 3, "MONTHLY", "2026-10-06", "2027-06-01", "14:00", 150, "Chemiesaal", 6, 12, "CLOSED", ["teacher3"], "ELECTIVE", "BLOCK_2"],
    ["English Conversation Club", 4, "WEEKLY", "2026-09-14", "2027-06-21", "13:15", 50, "Raum 1.08", 6, 18, "OPEN", ["teacher2"], "ELECTIVE", "BLOCK_1"],
    ["Lernförderung Mathematik", 6, "WEEKLY", "2026-09-14", "2027-06-21", "07:10", 50, "Raum 1.02", 4, 12, "OPEN", ["teacher"], "SUPPORT", "SUPPORT"],
    ["Schulband", 1, "WEEKLY", "2026-09-17", "2027-06-24", "15:00", 90, "Musiksaal", 6, 14, "DRAFT", ["teacher"], "ELECTIVE", "NONE"],
  ];
  const moduleSessions: ReturnType<typeof generateSessions>[] = [];
  demoModules.forEach(([title, cat, scheduleType, startDate, endDate, startTime, minutes, location, min, max, status, sups, kind, blk], i) => {
    const moduleId = sid(`module-${i}`);
    const sessions = generateSessions({ scheduleType, startDate, endDate, startTime, minutesPerSession: minutes });
    moduleSessions.push(sessions);
    sql.push(
      insert("modules", {
        id: moduleId, number: i + 1, school_year_id: sid("year-2026"), title, description: `${title}: Demo-Modul für Tests und Vorführungen.`,
        category_id: sid(`cat-${cat}`), provider_id: sups.includes("external") ? sid("provider-redcross") : sid("provider-school"),
        kind: kind ?? "ELECTIVE", block: blk ?? "NONE", schedule_type: scheduleType, start_date: startDate, end_date: endDate,
        total_minutes: sessions.length * minutes, minutes_per_session: minutes, default_start_time: startTime, location,
        min_participants: min, max_participants: max, min_participants_exception: min < 6, status, success_min_attendance: 80,
        created_by_id: sid("admin"), created_at: now, updated_at: now,
      }),
    );
    sups.forEach((u, j) => sql.push(insert("module_supervisors", { module_id: moduleId, user_id: sid(u), is_lead: j === 0 })));
    sessions.forEach((s, j) =>
      sql.push(
        insert("module_sessions", {
          id: sid(`module-${i}-session-${j}`), module_id: moduleId, starts_at: s.startsAt.getTime(), ends_at: s.endsAt.getTime(),
          duration_minutes: s.durationMinutes, cancelled: false,
        }),
      ),
    );
  });

  // Offene Anmeldephase und Beispiel-Anmeldungen (Sam Schüler bleibt zum Ausprobieren frei)
  sql.push(insert("registration_phases", { id: sid("phase-main"), school_year_id: sid("year-2026"), name: "Hauptanmeldung", opens_at: now - 2 * 86400000, closes_at: now + 21 * 86400000, status: "PLANNED", created_at: now }));
  const assigned: { student: number; module: number }[] = [];
  const seats = demoModules.map(([, , , , , , , , , max, status]) => ({ left: status === "OPEN" ? max : 0, waitPos: 0 }));
  for (let i = 0; i < 60; i++) {
    const wishes = [i % 7, (i * 3 + 1) % 7];
    for (const [w, mi] of wishes.entries()) {
      if (w > 0 && i % 3 !== 0) continue; // nur jede dritte Person mit Zweitwahl
      const seat = seats[mi]!;
      if (demoModules[mi]![10] !== "OPEN") continue;
      const status = seat.left > 0 ? "ASSIGNED" : "WAITLISTED";
      if (status === "ASSIGNED") {
        seat.left--;
        assigned.push({ student: i, module: mi });
      }
      sql.push(
        insert("enrollments", {
          id: sid(`enrollment-${i}-${mi}`), student_id: sid(`student-${i}`), module_id: sid(`module-${mi}`), status,
          registered_at: now - (60 - i) * 60000, waitlist_position: status === "WAITLISTED" ? ++seat.waitPos : null, updated_at: now,
        }),
      );
    }
  }

  // Anwesenheit für vergangene Termine; der jeweils letzte Termin bleibt offen,
  // damit Lehrpersonen eine offene Liste zum Ausprobieren haben.
  const recorder = (mi: number) => sid(demoModules[mi]![11][0]!);
  for (const { student, module: mi } of assigned) {
    const past = moduleSessions[mi]!.map((s, j) => ({ ...s, j })).filter((s) => s.endsAt.getTime() < now);
    const ended = past.length === moduleSessions[mi]!.length;
    for (const s of ended ? past : past.slice(0, -1)) {
      const roll = (student * 31 + s.j * 17 + mi * 7) % 100;
      // Einige Schüler fehlen deutlich öfter, damit alle Ampelfarben vorkommen.
      const absentRate = student % 9 === 0 ? 40 : student % 5 === 0 ? 20 : 6;
      const status = roll < absentRate ? "ABSENT" : roll < absentRate + 5 ? "EXCUSED" : "PRESENT";
      if (ended && past.length === 1) {
        // Abgeschlossenes Einzeltermin-Modul: Abschluss und Zertifikat für die Demo
        const passed = status === "PRESENT";
        sql.push(
          insert("module_completions", {
            id: sid(`completion-${student}-${mi}`), student_id: sid(`student-${student}`), module_id: sid(`module-${mi}`),
            status: passed ? "PASSED" : status === "ABSENT" ? "FAILED" : "OPEN", confirmed_by_id: recorder(mi),
            confirmed_at: now, completed_at: passed || status === "ABSENT" ? now : null, updated_at: now,
          }),
        );
        if (passed)
          sql.push(insert("certificates", { id: sid(`certificate-${student}-${mi}`), serial: `FTM-2026-DEMO${String(student).padStart(2, "0")}`, student_id: sid(`student-${student}`), module_id: sid(`module-${mi}`), created_at: now }));
      }
      sql.push(
        insert("attendances", {
          id: sid(`attendance-${student}-${mi}-${s.j}`), student_id: sid(`student-${student}`), module_id: sid(`module-${mi}`),
          session_id: sid(`module-${mi}-session-${s.j}`), status, credited_minutes: status === "PRESENT" ? s.durationMinutes : 0,
          recorded_by_id: recorder(mi), created_at: s.endsAt.getTime(), updated_at: s.endsAt.getTime(),
        }),
      );
    }
  }
  sql.push(
    insert("hour_adjustments", {
      id: sid("adjustment-0"), student_id: sid("student-0"), school_year_id: sid("year-2026"), minutes: 240,
      reason: "Projekttag Umwelt (anerkannt)", created_by_id: sid("admin"), created_at: now,
    }),
  );

  sql.push(insert("app_settings", { key: "certificate", value: JSON.stringify({ schoolName: "Demo-Gymnasium ChoiceFTM", place: "Musterstadt", signerTitle: "Schulleitung", showHours: true }), updated_at: now }));

  mkdirSync(".wrangler", { recursive: true });
  writeFileSync(OUT, sql.join("\n") + "\n");
  console.log(`Seed-SQL geschrieben: ${OUT} (${sql.length} Anweisungen)`);
  console.log(`Demo-Konten (Passwort: ${DEMO_PASSWORD}): admin@, lehrer@, betreuer@, schueler@choiceftm.local`);
}

main();
