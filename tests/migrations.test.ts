import { describe, expect, it } from "vitest";
import { MIGRATIONS } from "@/db/migrations.generated";
import { readMigrations } from "../scripts/bundle-migrations";

describe("gebündelte Migrationen", () => {
  it("entsprechen den SQL-Dateien in drizzle/ (sonst: npm run db:generate)", () => {
    expect(MIGRATIONS).toEqual(readMigrations());
  });
});

describe("Migrationen erhalten bestehende Daten", async () => {
  const { default: Database } = await import("better-sqlite3");
  it("Schuljahre, Module, Anmeldungen und Anwesenheit bleiben nach allen Migrationen erhalten", () => {
    const db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    const [first, ...rest] = readMigrations();
    const run = (sql: string) => sql.split("--> statement-breakpoint").forEach((s) => db.exec(s));
    run(first!.sql);
    db.exec(`
      INSERT INTO users (id, email, first_name, last_name, role, password_hash, login_key) VALUES
        ('t', 't@x', 'T', 'L', 'TEACHER', 'h', 'k'), ('s', 's@x', 'S', 'S', 'STUDENT', 'h', 'k');
      INSERT INTO school_years (id, name, start_date, end_date, registration_start, registration_end, active)
        VALUES ('y', '2026/27', '2026-09-01', '2027-07-01', 1, 2, 1);
      INSERT INTO modules (id, number, school_year_id, teacher_id, title, start_date, end_date) VALUES ('m', 1, 'y', 't', 'Fußball', '2026-10-01', '2026-12-01');
      INSERT INTO sessions (id, module_id, starts_at, duration_minutes) VALUES ('x', 'm', 1000, 90);
      INSERT INTO enrollments (id, student_id, module_id) VALUES ('e', 's', 'm');
      INSERT INTO attendances (session_id, student_id, present) VALUES ('x', 's', 1);
    `);
    db.exec("UPDATE users SET class_name = '3aWF' WHERE id = 's'");
    for (const m of rest) run(m.sql);
    // Klassenhistorie: aktuelle Klasse wird für das aktive Schuljahr übernommen
    expect(db.prepare("SELECT student_id, school_year_id, class_name, cohort FROM class_history").all()).toEqual([
      { student_id: "s", school_year_id: "y", class_name: "3aWF", cohort: "27" },
    ]);
    expect(db.prepare("SELECT name, semester2_start FROM school_years").get()).toEqual({ name: "2026/27", semester2_start: null });
    expect(db.prepare("SELECT title, co_teacher_id, registration_start FROM modules").get()).toEqual({ title: "Fußball", co_teacher_id: null, registration_start: null });
    expect(db.prepare("SELECT category FROM modules").get()).toEqual({ category: "SPORT" });
    expect(db.prepare("SELECT target_hours, max_parallel_modules FROM school_years").get()).toEqual({ target_hours: 175, max_parallel_modules: 4 });
    expect(db.prepare("SELECT count(*) AS n FROM enrollments").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT present FROM attendances").get()).toEqual({ present: 1 });
    db.exec("INSERT INTO class_heads (class_name, teacher_id) VALUES ('3a', 't')");
    expect(db.prepare("SELECT teacher_id FROM class_heads WHERE class_name = '3a'").get()).toEqual({ teacher_id: "t" });
    // Kategorien sind jetzt eine Tabelle mit den bisherigen sieben Startwerten
    expect(db.prepare("SELECT count(*) AS n FROM categories").get()).toEqual({ n: 7 });
    expect(db.prepare("SELECT label FROM categories c JOIN modules m ON m.category = c.key").get()).toEqual({ label: "Sport" });
  });
});
