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

  mkdirSync(".wrangler", { recursive: true });
  writeFileSync(OUT, sql.join("\n") + "\n");
  console.log(`Seed-SQL geschrieben: ${OUT} (${sql.length} Anweisungen)`);
  console.log(`Demo-Konten (Passwort: ${DEMO_PASSWORD}): admin@, lehrer@, betreuer@, schueler@choiceftm.local`);
}

main();
