/**
 * Prüft die Stunden- und Quotenabfragen (src/lib/data.ts) gegen eine echte
 * SQLite-Datenbank mit dem Schema aus drizzle/ – also dieselben SQL-Abfragen wie in D1.
 */
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { readMigrations } from "../scripts/bundle-migrations";

const sqlite = new Database(":memory:");
const db = drizzle(sqlite, { schema });
vi.mock("@/db", () => ({ getDb: () => db, schema }));

const { enrollmentStats, openAttendanceChecks, studentClashes, studentTotals } = await import("@/lib/data");

const DAY = 86400000;
const now = Date.now();
const year = {
  id: "y1", name: "2026/27", startDate: "2026-09-01", endDate: "2027-07-01", targetHours: 3, maxParallelModules: 4,
  semester2Start: null, freeDays: null, classes: null, promotedAt: null, active: true,
};

beforeAll(() => {
  for (const m of readMigrations()) for (const stmt of m.sql.split("--> statement-breakpoint")) sqlite.exec(stmt);
  const user = (id: string, role: string) =>
    sqlite.prepare("INSERT INTO users (id, email, first_name, last_name, role, password_hash, login_key) VALUES (?, ?, ?, ?, ?, 'x', 'k')").run(id, `${id}@x`, id, id, role);
  user("t", "TEACHER");
  user("a", "STUDENT");
  user("b", "STUDENT");
  user("c", "STUDENT");
  sqlite.prepare("INSERT INTO school_years (id, name, start_date, end_date, target_hours, active) VALUES ('y1', '2026/27', '2026-09-01', '2027-07-01', 3, 1)").run();
  sqlite.prepare("INSERT INTO modules (id, number, school_year_id, teacher_id, title, start_date, end_date) VALUES ('m1', 1, 'y1', 't', 'Fußball', '2026-09-01', '2026-12-01')").run();
  // 4 Termine à 55 min (zählen je als 1 Unterrichtsstunde = 50 min): drei vergangen, einer in der Zukunft
  [-3, -2, -1, 5].forEach((d, i) =>
    sqlite.prepare("INSERT INTO sessions (id, module_id, starts_at, duration_minutes) VALUES (?, 'm1', ?, 55)").run(`s${i}`, now + d * DAY),
  );
  for (const s of ["a", "b"]) sqlite.prepare("INSERT INTO enrollments (id, student_id, module_id) VALUES (?, ?, 'm1')").run(`e${s}`, s);
  const att = (session: string, student: string, present: number) =>
    sqlite.prepare("INSERT INTO attendances (session_id, student_id, present) VALUES (?, ?, ?)").run(session, student, present);
  // a: 3× erfasst, 2× anwesend → 67 % gelb; b: 2× erfasst, 2× anwesend → 100 % grün (Termin s2 noch offen)
  att("s0", "a", 1); att("s1", "a", 1); att("s2", "a", 0);
  att("s0", "b", 1); att("s1", "b", 1);
});

describe("enrollmentStats", () => {
  it("zählt geplante, stattgefundene und besuchte Minuten je Anmeldung", async () => {
    const rows = await enrollmentStats("y1");
    const a = rows.find((r) => r.studentId === "a")!;
    const b = rows.find((r) => r.studentId === "b")!;
    expect(a).toMatchObject({ plannedMinutes: 200, heldMinutes: 150, presentMinutes: 100, quota: 67, light: "yellow", finished: false });
    expect(b).toMatchObject({ plannedMinutes: 200, heldMinutes: 100, presentMinutes: 100, quota: 100, light: "green" });
  });
  it("filtert nach Schüler", async () => {
    expect(await enrollmentStats("y1", { studentId: "b" })).toHaveLength(1);
  });
});

describe("studentTotals", () => {
  it("liefert Stunden, offene Stunden und Zuteilungsstatus aller Schüler", async () => {
    const rows = await studentTotals(year);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId.a).toMatchObject({ completedMinutes: 100, openMinutes: 50, plannedMinutes: 200, insufficient: false, modules: 1 });
    expect(byId.c).toMatchObject({ completedMinutes: 0, plannedMinutes: 0, modules: 0, insufficient: true, light: "neutral" });
  });
});

describe("openAttendanceChecks", () => {
  it("findet vergangene Termine mit fehlenden Einträgen", async () => {
    const rows = await openAttendanceChecks("y1", "t");
    expect(rows.map((r) => r.id)).toEqual(["s2"]);
  });
});

describe("studentClashes", () => {
  it("meldet Module, deren kommende Termine sich mit gebuchten Modulen überschneiden", async () => {
    const mod = (id: string, number: number, start: number) => {
      sqlite.prepare("INSERT INTO modules (id, number, school_year_id, teacher_id, title, start_date, end_date) VALUES (?, ?, 'y1', 't', ?, '2026-09-01', '2027-06-01')").run(id, number, id);
      sqlite.prepare("INSERT INTO sessions (id, module_id, starts_at, duration_minutes) VALUES (?, ?, ?, 60)").run(`${id}-s`, id, start);
    };
    // m1 (gebucht von a und b) hat einen kommenden Termin bei now + 5 Tage, 60 min
    mod("overlap", 10, now + 5 * DAY + 30 * 60000); // beginnt mitten im Termin
    mod("adjacent", 11, now + 5 * DAY + 60 * 60000); // beginnt genau am Ende → keine Überschneidung
    mod("past", 12, now - 1 * DAY - 10 * 60000); // überschneidet nur einen vergangenen Termin
    const clashes = await studentClashes("a", "y1", now);
    expect(clashes.get("overlap")).toMatchObject({ otherTitle: "Fußball" });
    expect(clashes.has("adjacent")).toBe(false);
    expect(clashes.has("past")).toBe(false);
    expect((await studentClashes("c", "y1", now)).size).toBe(0);
  });
});
