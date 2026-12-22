/**
 * Datenbank von ChoiceFTM: sechs Kerntabellen plus Klassenvorstände.
 *
 *   users ──< enrollments >── modules ──< sessions ──< attendances >── users
 *               (Anmeldung)                (Termine)     (Anwesenheit)
 *   school_years ──< modules
 *
 * - users          Benutzer (Administrator, Lehrperson, Schüler)
 * - school_years   Schuljahre mit Stundenziel, zwei Semestern und Klassenliste
 * - modules        Wahlmodule eines Semesters, mit Lehrperson und Anmeldezeitraum
 * - sessions       Termine eines Moduls (Datum, Uhrzeit, Dauer)
 * - enrollments    Anmeldung: welcher Schüler ist in welchem Modul
 * - attendances    Anwesenheit: war ein Schüler bei einem Termin da (ja/nein)
 * - class_heads    Klassenvorstand: welche Lehrperson führt welche Klasse
 * - categories     Modulkategorien (pflegt die Administration)
 *
 * Zeitpunkte werden als Millisekunden (UTC) gespeichert, Kalendertage als
 * Text "JJJJ-MM-TT", Dauern als ganze Minuten.
 */
import { relations, sql } from "drizzle-orm";
import { MODULE_KINDS } from "../lib/module-kinds";
import { ROOM_PLACES } from "../lib/locations";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const ROLES = ["ADMIN", "TEACHER", "STUDENT"] as const;
export type Role = (typeof ROLES)[number];

/**
 * Modulart: Pro Woche besucht jeder Schüler 1 Einheit Soziales und 4 Einheiten
 * Fachspezifisches (ein 4-stündiges Modul oder zwei 2-stündige).
 */
export { MODULE_KINDS, type ModuleKind } from "../lib/module-kinds";

export const SCHEDULES = ["ONCE", "WEEKLY", "CUSTOM"] as const;
export type Schedule = (typeof SCHEDULES)[number];

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = (name = "created_at") =>
  integer(name, { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

// 1. Benutzer ────────────────────────────────────────────────────────────────

export const users = sqliteTable(
  "users",
  {
    id: id(),
    email: text("email").notNull().unique(),
    /** Bei Lehrpersonen darf der Vorname leer sein (nur Nachname bekannt), siehe fullName(). */
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    role: text("role", { enum: ROLES }).notNull(),
    /** Nur bei Schülern, z. B. "3a" */
    className: text("class_name"),
    /** Lehrerkürzel der Schule, z. B. "ANW". Unterscheidet Lehrpersonen mit gleichem Nachnamen. */
    shortCode: text("short_code"),
    passwordHash: text("password_hash").notNull(),
    /**
     * Geheimer Schlüssel, mit dem das Login-Cookie signiert wird. Ein neuer
     * Schlüssel meldet den Benutzer auf allen Geräten ab (z. B. nach Passwortänderung).
     */
    loginKey: text("login_key")
      .notNull()
      .$defaultFn(() => crypto.randomUUID()),
    /** Schutz vor Passwort-Raten: Fehlversuche und Sperre bis (ms) */
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: integer("locked_until"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** Schul-E-Mail per Code bestätigt (bei Selbstregistrierung mit E-Mail-Versand). Bestehende Konten gelten als bestätigt. */
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(true),
    /**
     * Einmalcode per E-Mail (Registrierung bestätigen oder Passwort zurücksetzen):
     * nur als SHA-256-Hash, mit Ablaufzeit (ms) und Zähler für Fehlversuche.
     */
    codeHash: text("code_hash"),
    codePurpose: text("code_purpose", { enum: ["VERIFY", "RESET"] }),
    codeExpires: integer("code_expires"),
    codeAttempts: integer("code_attempts").notNull().default(0),
    codeSentAt: integer("code_sent_at"),
    /** Einführung beim ersten Login vollständig durchgeklickt (ms). Solange leer, ist sie Pflicht. */
    tutorialDoneAt: integer("tutorial_done_at"),
    createdAt: createdAt(),
  },
  (t) => [index("users_role_idx").on(t.role, t.lastName), uniqueIndex("users_short_code_idx").on(t.shortCode)],
);

// 2. Schuljahre ──────────────────────────────────────────────────────────────

export const schoolYears = sqliteTable("school_years", {
  id: id(),
  name: text("name").notNull().unique(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  /** Jährliches Stundenziel, Standard 175 */
  targetHours: integer("target_hours").notNull().default(175),
  /**
   * Anmeldelimit: so viele mehrtägige Module darf ein Schüler sich selbst
   * gleichzeitig (zeitlich parallel laufend) buchen. Eintägige Kurse zählen nicht.
   */
  maxParallelModules: integer("max_parallel_modules").notNull().default(4),
  /** Beginn des 2. Semesters (JJJJ-MM-TT). Leer = Mitte des Schuljahres. */
  semester2Start: text("semester2_start"),
  /**
   * Weitere schulfreie Tage der Schule (z. B. schulautonome Tage), eine Zeile pro Tag oder Zeitraum.
   * Ferien und Feiertage in Vorarlberg kennt die App selbst (src/lib/school-calendar.ts).
   */
  freeDays: text("free_days"),
  /** Klassen zur Auswahl für Schüler, eine pro Zeile (pflegt die Administration). */
  classes: text("classes"),
  /** Zeitpunkt (ms) des ersten Schuljahreswechsels in dieses Jahr: Klassenvorstände sind dann schon mitgewandert. */
  promotedAt: integer("promoted_at"),
  /** Genau ein Schuljahr ist aktiv; ältere bleiben als Historie erhalten. */
  active: integer("active", { mode: "boolean" }).notNull().default(false),
});

// 3. Module ──────────────────────────────────────────────────────────────────

export const modules = sqliteTable(
  "modules",
  {
    id: id(),
    /** Interne, eindeutige laufende Nummer (Zertifikate, Reihenfolge). Angezeigt wird die Nummer je Semester, siehe semesterNumbers() in src/lib/rules.ts */
    number: integer("number").notNull().unique(),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id),
    /** Verantwortliche Lehrperson (die zuerst gewählte); weitere stehen in `module_teachers` */
    teacherId: text("teacher_id")
      .notNull()
      .references(() => users.id),
    /** Veraltet (bis Migration 0015): weitere Lehrpersonen stehen jetzt in `module_teachers`. */
    coTeacherId: text("co_teacher_id").references(() => users.id),
    title: text("title").notNull(),
    /** Kategorie (Schlüssel aus `categories`), z. B. "NACHHILFE" */
    category: text("category").notNull().default("SONSTIGES"),
    /** Eigenes Icon (Name aus src/lib/icons.tsx); leer = automatisch passend zum Titel bzw. Icon der Kategorie */
    icon: text("icon"),
    description: text("description").notNull().default(""),
    /** Externer Partner, z. B. "Rotes Kreuz" (leer = schulintern) */
    partner: text("partner"),
    contact: text("contact"),
    location: text("location").notNull().default(""),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    schedule: text("schedule", { enum: SCHEDULES }).notNull().default("WEEKLY"),
    minParticipants: integer("min_participants").notNull().default(6),
    maxParticipants: integer("max_participants").notNull().default(36),
    /** Optionaler Kostenbeitrag in Cent */
    costCents: integer("cost_cents"),
    /**
     * Anmeldezeitraum (ms), beim Anlegen Pflicht (meist 1–2 Wochen vor dem Beginn). Leer (ältere Module) = jederzeit,
     * solange das Modul nicht vorbei ist.
     */
    registrationStart: integer("registration_start"),
    registrationEnd: integer("registration_end"),
    /**
     * Für welche Klassenstufen das Modul angeboten wird, z. B. "5" oder "3,4".
     * Leer = für alle Klassenstufen.
     */
    grades: text("grades"),
    /** Modulart: Soziales oder Fachspezifisch */
    kind: text("kind", { enum: MODULE_KINDS }).notNull().default("FACH"),
    createdAt: createdAt(),
  },
  (t) => [index("modules_year_idx").on(t.schoolYearId), index("modules_teacher_idx").on(t.teacherId)],
);

/** Weitere verantwortliche Lehrpersonen eines Moduls (dieselben Rechte wie `modules.teacher_id`). */
export const moduleTeachers = sqliteTable(
  "module_teachers",
  {
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.moduleId, t.userId] }), index("module_teachers_user_idx").on(t.userId)],
);

/** Räume zur Auswahl beim Ort eines Moduls (pflegt die Administration unter /raeume). */
export const rooms = sqliteTable(
  "rooms",
  {
    id: id(),
    /** "HTL" (HTL Dornbirn) oder "WIFI" */
    place: text("place", { enum: ROOM_PLACES }).notNull(),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("rooms_place_name_idx").on(t.place, t.name)],
);

// 4. Termine ─────────────────────────────────────────────────────────────────

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
  },
  (t) => [index("sessions_module_idx").on(t.moduleId, t.startsAt), index("sessions_starts_idx").on(t.startsAt)],
);

// 5. Anmeldungen ─────────────────────────────────────────────────────────────

export const enrollments = sqliteTable(
  "enrollments",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("enrollments_student_module_uq").on(t.studentId, t.moduleId), index("enrollments_module_idx").on(t.moduleId)],
);

// 6. Anwesenheit ─────────────────────────────────────────────────────────────

export const attendances = sqliteTable(
  "attendances",
  {
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** true = anwesend, false = abwesend */
    present: integer("present", { mode: "boolean" }).notNull(),
    recordedAt: createdAt("recorded_at"),
    /** true = von der Demo-Uhr beim Vorspulen erzeugt; nur bei aktiver Demo-Uhr sichtbar */
    simulated: integer("simulated", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.sessionId, t.studentId] }), index("attendances_student_idx").on(t.studentId)],
);

// 7. Klassenvorstände ───────────────────────────────────────────────────────

/**
 * Jede Klasse hat höchstens einen Klassenvorstand (eine Lehrperson). Er sieht die
 * Stunden seiner Klasse, trägt ihre Schüler in Module ein und setzt ihr Passwort zurück.
 * Eine Lehrperson kann mehrere Klassen führen.
 */
export const classHeads = sqliteTable(
  "class_heads",
  {
    className: text("class_name").primaryKey(),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [index("class_heads_teacher_idx").on(t.teacherId)],
);

/**
 * Klassenhistorie: in welcher Klasse war ein Schüler in welchem Schuljahr.
 * `users.class_name` ist immer die aktuelle Klasse; hier bleibt jede frühere
 * erhalten, damit man in der 5. Klasse die letzten drei Jahre nachverfolgen kann.
 */
export const classHistory = sqliteTable(
  "class_history",
  {
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id, { onDelete: "cascade" }),
    className: text("class_name").notNull(),
    /** Jahrgang der Klasse, z. B. "27": bleibt beim Aufsteigen gleich (3aWF → 4aWF, beide Jahrgang 27) */
    cohort: text("cohort"),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.schoolYearId] }), index("class_history_year_idx").on(t.schoolYearId, t.className)],
);

// 8. Kategorien ─────────────────────────────────────────────────────────────

/**
 * Kategorien der Wahlmodule (Filter in der Modulwahl). Die Administration legt sie an,
 * benennt sie um, sortiert und löscht sie. Module speichern den Schlüssel.
 */
export const categories = sqliteTable("categories", {
  key: text("key").primaryKey(),
  label: text("label").notNull(),
  sort: integer("sort").notNull().default(0),
  /** Hervorgehoben (blaues Etikett), z. B. Nachhilfe */
  highlight: integer("highlight", { mode: "boolean" }).notNull().default(false),
  /** Icon (Name aus src/lib/icons.tsx) und Farbe; Module übernehmen die Farbe */
  icon: text("icon").notNull().default("sparkles"),
  color: text("color").notNull().default("slate"),
});

// Beziehungen (für bequeme Abfragen mit `with`) ──────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  enrollments: many(enrollments),
  modules: many(modules, { relationName: "teacher" }),
  coModules: many(moduleTeachers),
}));
export const schoolYearsRelations = relations(schoolYears, ({ many }) => ({ modules: many(modules) }));
export const modulesRelations = relations(modules, ({ one, many }) => ({
  schoolYear: one(schoolYears, { fields: [modules.schoolYearId], references: [schoolYears.id] }),
  teacher: one(users, { fields: [modules.teacherId], references: [users.id], relationName: "teacher" }),
  coTeachers: many(moduleTeachers),
  sessions: many(sessions),
  enrollments: many(enrollments),
}));
export const moduleTeachersRelations = relations(moduleTeachers, ({ one }) => ({
  module: one(modules, { fields: [moduleTeachers.moduleId], references: [modules.id] }),
  user: one(users, { fields: [moduleTeachers.userId], references: [users.id] }),
}));
export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  module: one(modules, { fields: [sessions.moduleId], references: [modules.id] }),
  attendances: many(attendances),
}));
export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  student: one(users, { fields: [enrollments.studentId], references: [users.id] }),
  module: one(modules, { fields: [enrollments.moduleId], references: [modules.id] }),
}));
export const attendancesRelations = relations(attendances, ({ one }) => ({
  session: one(sessions, { fields: [attendances.sessionId], references: [sessions.id] }),
  student: one(users, { fields: [attendances.studentId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type SchoolYear = typeof schoolYears.$inferSelect;
export type Module = typeof modules.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
