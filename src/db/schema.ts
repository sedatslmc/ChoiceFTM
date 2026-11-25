/**
 * ChoiceFTM – Datenbankmodell (Cloudflare D1 / SQLite, Drizzle ORM)
 *
 * Konventionen:
 * - IDs sind zufällige UUIDs (Text).
 * - Zeitpunkte werden als Millisekunden (integer, `timestamp_ms`) gespeichert,
 *   reine Kalendertage als Text im Format YYYY-MM-DD.
 * - Zeitdauern als ganze Minuten (*Minutes), Stundenziele als ganze Stunden (*Hours).
 * - Alles, was zu einem Schuljahr gehört, verweist auf `school_years`. Dadurch
 *   können mehrere Schuljahre parallel bzw. nacheinander verwaltet werden und
 *   historische Daten bleiben erhalten.
 * - Datenbankfelder sind englisch, die Oberfläche ist deutsch.
 *
 * Nach Änderungen: `npm run db:generate` erzeugt eine neue SQL-Migration in /drizzle.
 */
import { relations, sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`)
    .$onUpdateFn(() => new Date());
const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });
const bool = (name: string) => integer(name, { mode: "boolean" });

// ─── Aufzählungen ───────────────────────────────────────────────────────────

export const ROLES = ["ADMIN", "TEACHER", "STUDENT"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "INACTIVE", "INVITED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const TOKEN_TYPES = ["PASSWORD_RESET", "EMAIL_VERIFICATION", "INVITATION"] as const;
export const SCHOOL_YEAR_STATUSES = ["NEW", "ACTIVE", "INACTIVE", "ARCHIVED"] as const;
export const ALLOCATION_MODES = ["FIRST_COME_FIRST_SERVED", "ADMIN_ONLY"] as const;
export const REGISTRATION_PHASE_STATUSES = ["PLANNED", "OPEN", "CLOSED"] as const;
export const PROVIDER_TYPES = ["INTERNAL", "EXTERNAL"] as const;
/** ELECTIVE = Wahlmodul, SUPPORT = Förderstunde, OTHER = weiteres anrechenbares Angebot */
export const MODULE_KINDS = ["ELECTIVE", "SUPPORT", "OTHER"] as const;
export const MODULE_BLOCKS = ["BLOCK_1", "BLOCK_2", "SUPPORT", "NONE"] as const;
export const SCHEDULE_TYPES = ["ONCE", "WEEKLY", "BIWEEKLY", "MONTHLY", "CUSTOM"] as const;
export const MODULE_STATUSES = ["DRAFT", "OPEN", "CLOSED", "INACTIVE"] as const;
export type ModuleStatus = (typeof MODULE_STATUSES)[number];
/** "Noch nicht angemeldet" wird nicht gespeichert, sondern ergibt sich aus dem Fehlen einer Anmeldung. */
export const ENROLLMENT_STATUSES = ["REGISTERED", "ASSIGNED", "WAITLISTED", "NOT_ASSIGNED", "WITHDRAWN"] as const;
export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "EXCUSED"] as const;
export const COMPLETION_STATUSES = ["OPEN", "PASSED", "FAILED"] as const;

// ─── Benutzer, Authentifizierung, Rollen ───────────────────────────────────

export const users = sqliteTable(
  "users",
  {
    id: id(),
    email: text("email").notNull().unique(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    /** Null, wenn sich die Person nur per SSO anmeldet oder noch eingeladen ist. */
    passwordHash: text("password_hash"),
    role: text("role", { enum: ROLES }).notNull(),
    status: text("status", { enum: USER_STATUSES }).notNull().default("ACTIVE"),
    emailVerifiedAt: timestamp("email_verified_at"),
    lastLoginAt: timestamp("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("users_role_status_idx").on(t.role, t.status), index("users_name_idx").on(t.lastName, t.firstName)],
);

/** Schülerspezifische Daten (1:1 zu users mit Rolle STUDENT). */
export const studentProfiles = sqliteTable(
  "student_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Klasse, z. B. "4b" */
    className: text("class_name").notNull(),
  },
  (t) => [index("student_profiles_class_idx").on(t.className)],
);

/** Daten von Lehrpersonen und Betreuern (1:1 zu users mit Rolle TEACHER). */
export const staffProfiles = sqliteTable("staff_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Externe Betreuer (z. B. Rotes Kreuz) gehören zu einem Anbieter. */
  isExternal: bool("is_external").notNull().default(false),
  providerId: text("provider_id").references(() => providers.id, { onDelete: "set null" }),
  phone: text("phone"),
});

/**
 * Serverseitige Sitzung. Im Cookie liegt nur das zufällige Token;
 * in der Datenbank wird ausschließlich dessen SHA-256-Hash gespeichert.
 */
export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: createdAt(),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

/** Verknüpfung mit externen Identitätsanbietern (OpenID Connect / SAML) – Vorbereitung für SSO. */
export const authAccounts = sqliteTable(
  "auth_accounts",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** z. B. "oidc:schule" oder "saml:bildungsportal" */
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("auth_accounts_provider_uq").on(t.provider, t.providerAccountId), index("auth_accounts_user_idx").on(t.userId)],
);

/** Einmal-Tokens für Passwort-Zurücksetzung, Einladung und E-Mail-Verifizierung (nur Hash gespeichert). */
export const verificationTokens = sqliteTable(
  "verification_tokens",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    type: text("type", { enum: TOKEN_TYPES }).notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("verification_tokens_user_type_idx").on(t.userId, t.type)],
);

// ─── Schuljahre und Einstellungen ───────────────────────────────────────────

export const schoolYears = sqliteTable(
  "school_years",
  {
    id: id(),
    /** z. B. "2026/27" */
    name: text("name").notNull().unique(),
    /** YYYY-MM-DD */
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    status: text("status", { enum: SCHOOL_YEAR_STATUSES }).notNull().default("NEW"),
    /** Standard-Stundenziel pro Schüler */
    defaultTargetHours: integer("default_target_hours").notNull().default(175),

    // Stundenmodell (Wochenstunden) – organisatorisches Grundmodell
    weeklySupportHours: integer("weekly_support_hours").notNull().default(1),
    weeklyBlock1Hours: integer("weekly_block1_hours").notNull().default(2),
    weeklyBlock2Hours: integer("weekly_block2_hours").notNull().default(2),
    /** Wird die Förderstunde auf das Jahresziel angerechnet? */
    supportCountsToTarget: bool("support_counts_to_target").notNull().default(true),

    // Ampelsystem für Anwesenheit (Prozent)
    attendanceGreenMin: integer("attendance_green_min").notNull().default(80),
    attendanceYellowMin: integer("attendance_yellow_min").notNull().default(60),
    /** Mindestanzahl vergangener Termine für eine aussagekräftige Ampel (sonst Grau) */
    attendanceMinSessions: integer("attendance_min_sessions").notNull().default(3),

    // Anmeldung
    allocationMode: text("allocation_mode", { enum: ALLOCATION_MODES }).notNull().default("FIRST_COME_FIRST_SERVED"),
    waitlistEnabled: bool("waitlist_enabled").notNull().default(true),
    /** Dürfen Schüler sich während der offenen Anmeldephase selbst abmelden? */
    allowSelfWithdrawal: bool("allow_self_withdrawal").notNull().default(false),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("school_years_status_idx").on(t.status)],
);

/** Anmeldezeitraum bzw. Anmeldephase innerhalb eines Schuljahres. */
export const registrationPhases = sqliteTable(
  "registration_phases",
  {
    id: id(),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    opensAt: timestamp("opens_at").notNull(),
    closesAt: timestamp("closes_at").notNull(),
    status: text("status", { enum: REGISTRATION_PHASE_STATUSES }).notNull().default("PLANNED"),
    createdAt: createdAt(),
  },
  (t) => [index("registration_phases_year_status_idx").on(t.schoolYearId, t.status)],
);

/** Individuell abweichendes Stundensoll eines Schülers in einem Schuljahr. */
export const studentHourTargets = sqliteTable(
  "student_hour_targets",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id, { onDelete: "cascade" }),
    targetHours: integer("target_hours").notNull(),
    reason: text("reason"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("student_hour_targets_uq").on(t.studentId, t.schoolYearId)],
);

/** Globale Einstellungen (Schulname, Logo, Zertifikatstexte …) als Schlüssel/Wert. */
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
  updatedAt: updatedAt(),
});

// ─── Module ─────────────────────────────────────────────────────────────────

/** Anbieter eines Moduls: die Schule selbst oder externe Partner. */
export const providers = sqliteTable("providers", {
  id: id(),
  name: text("name").notNull().unique(),
  type: text("type", { enum: PROVIDER_TYPES }).notNull().default("EXTERNAL"),
  contactName: text("contact_name"),
  contactEmail: text("contact_email"),
  phone: text("phone"),
  website: text("website"),
  createdAt: createdAt(),
});

export const moduleCategories = sqliteTable("module_categories", {
  id: id(),
  name: text("name").notNull().unique(),
  /** Farbschlüssel aus dem Designsystem, z. B. "sky", "violet" */
  color: text("color").notNull().default("slate"),
});

export const modules = sqliteTable(
  "modules",
  {
    id: id(),
    /** Fortlaufende Modulnummer (Anzeige als "Modul-ID"), wird beim Anlegen vergeben. */
    number: integer("number").notNull().unique(),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    categoryId: text("category_id").references(() => moduleCategories.id, { onDelete: "set null" }),
    providerId: text("provider_id").references(() => providers.id, { onDelete: "set null" }),
    kind: text("kind", { enum: MODULE_KINDS }).notNull().default("ELECTIVE"),
    block: text("block", { enum: MODULE_BLOCKS }).notNull().default("NONE"),

    scheduleType: text("schedule_type", { enum: SCHEDULE_TYPES }).notNull().default("WEEKLY"),
    /** YYYY-MM-DD */
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    /** Geplanter Gesamtumfang in Minuten */
    totalMinutes: integer("total_minutes").notNull(),
    /** Dauer einer Einheit in Minuten */
    minutesPerSession: integer("minutes_per_session").notNull(),
    /** Übliche Startzeit der Termine (Ortszeit HH:MM), Grundlage für die Terminerzeugung */
    defaultStartTime: text("default_start_time").notNull().default("14:00"),
    location: text("location").notNull().default(""),

    minParticipants: integer("min_participants").notNull().default(6),
    maxParticipants: integer("max_participants").notNull().default(36),
    /** Ausnahme von der Mindestteilnehmerzahl, durch Administrator genehmigt */
    minParticipantsException: bool("min_participants_exception").notNull().default(false),

    contact: text("contact"),
    /** Optionaler Kostenbeitrag in Cent */
    costCents: integer("cost_cents"),
    status: text("status", { enum: MODULE_STATUSES }).notNull().default("DRAFT"),
    /** Erfolgskriterium: Mindestanwesenheit in Prozent */
    successMinAttendance: integer("success_min_attendance").notNull().default(80),

    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("modules_year_status_idx").on(t.schoolYearId, t.status), index("modules_category_idx").on(t.categoryId)],
);

/** Betreuer eines Moduls (eine oder mehrere Personen). */
export const moduleSupervisors = sqliteTable(
  "module_supervisors",
  {
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Hauptverantwortliche Person (erscheint z. B. auf dem Zertifikat) */
    isLead: bool("is_lead").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.moduleId, t.userId] }), index("module_supervisors_user_idx").on(t.userId)],
);

/** Konkreter Termin bzw. Unterrichtseinheit eines Moduls. */
export const moduleSessions = sqliteTable(
  "module_sessions",
  {
    id: id(),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at").notNull(),
    endsAt: timestamp("ends_at").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    /** Abweichender Ort, sonst gilt der Ort des Moduls */
    location: text("location"),
    cancelled: bool("cancelled").notNull().default(false),
    note: text("note"),
  },
  (t) => [index("module_sessions_module_start_idx").on(t.moduleId, t.startsAt), index("module_sessions_start_idx").on(t.startsAt)],
);

// ─── Anmeldung und Zuteilung ────────────────────────────────────────────────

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
    status: text("status", { enum: ENROLLMENT_STATUSES }).notNull().default("REGISTERED"),
    /** Anmeldedatum (für "First come, first served") */
    registeredAt: timestamp("registered_at")
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    waitlistPosition: integer("waitlist_position"),
    /** Wer zuletzt den Status geändert hat (z. B. manuelle Zuteilung) */
    changedById: text("changed_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("enrollments_student_module_uq").on(t.studentId, t.moduleId),
    index("enrollments_module_status_idx").on(t.moduleId, t.status),
    index("enrollments_student_status_idx").on(t.studentId, t.status),
  ],
);

// ─── Anwesenheit und Stunden ────────────────────────────────────────────────

export const attendances = sqliteTable(
  "attendances",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => moduleSessions.id, { onDelete: "cascade" }),
    status: text("status", { enum: ATTENDANCE_STATUSES }).notNull(),
    /** Anrechenbare Minuten (bei PRESENT standardmäßig die Termindauer) */
    creditedMinutes: integer("credited_minutes").notNull().default(0),
    recordedById: text("recorded_by_id").references(() => users.id, { onDelete: "set null" }),
    recordedAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("attendances_session_student_uq").on(t.sessionId, t.studentId),
    index("attendances_student_module_idx").on(t.studentId, t.moduleId),
    index("attendances_module_idx").on(t.moduleId),
  ],
);

/** Manuelle Stundenkorrektur oder Anrechnung weiterer Angebote – mit Zeitstempel und Benutzerkennung. */
export const hourAdjustments = sqliteTable(
  "hour_adjustments",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schoolYearId: text("school_year_id")
      .notNull()
      .references(() => schoolYears.id, { onDelete: "cascade" }),
    /** Positiv oder negativ */
    minutes: integer("minutes").notNull(),
    reason: text("reason").notNull(),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("hour_adjustments_student_year_idx").on(t.studentId, t.schoolYearId)],
);

// ─── Abschluss und Zertifikate ──────────────────────────────────────────────

export const moduleCompletions = sqliteTable(
  "module_completions",
  {
    id: id(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    status: text("status", { enum: COMPLETION_STATUSES }).notNull().default("OPEN"),
    confirmedById: text("confirmed_by_id").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at"),
    completedAt: timestamp("completed_at"),
    note: text("note"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("module_completions_uq").on(t.studentId, t.moduleId), index("module_completions_module_status_idx").on(t.moduleId, t.status)],
);

export const certificates = sqliteTable(
  "certificates",
  {
    id: id(),
    /** Lesbare, eindeutige Zertifikatsnummer */
    serial: text("serial").notNull().unique(),
    studentId: text("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: text("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    issuedAt: createdAt(),
    /** Schlüssel des PDFs im R2-Bucket */
    documentKey: text("document_key"),
  },
  (t) => [uniqueIndex("certificates_uq").on(t.studentId, t.moduleId)],
);

// ─── Protokollierung ────────────────────────────────────────────────────────

/** Protokoll wichtiger Änderungen (wer hat wann was geändert). */
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: id(),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** z. B. "user.create", "auth.login", "attendance.update" */
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    metadata: text("metadata", { mode: "json" }),
    ipAddress: text("ip_address"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_actor_idx").on(t.actorId),
    index("audit_logs_created_idx").on(t.createdAt),
  ],
);

// ─── Relationen (für db.query.*) ────────────────────────────────────────────

export const usersRelations = relations(users, ({ one, many }) => ({
  student: one(studentProfiles),
  staff: one(staffProfiles),
  sessions: many(sessions),
  supervisedModules: many(moduleSupervisors),
}));

export const studentProfilesRelations = relations(studentProfiles, ({ one }) => ({
  user: one(users, { fields: [studentProfiles.userId], references: [users.id] }),
}));

export const staffProfilesRelations = relations(staffProfiles, ({ one }) => ({
  user: one(users, { fields: [staffProfiles.userId], references: [users.id] }),
  provider: one(providers, { fields: [staffProfiles.providerId], references: [providers.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const verificationTokensRelations = relations(verificationTokens, ({ one }) => ({
  user: one(users, { fields: [verificationTokens.userId], references: [users.id] }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorId], references: [users.id] }),
}));

export const modulesRelations = relations(modules, ({ one, many }) => ({
  schoolYear: one(schoolYears, { fields: [modules.schoolYearId], references: [schoolYears.id] }),
  category: one(moduleCategories, { fields: [modules.categoryId], references: [moduleCategories.id] }),
  provider: one(providers, { fields: [modules.providerId], references: [providers.id] }),
  supervisors: many(moduleSupervisors),
  sessions: many(moduleSessions),
  enrollments: many(enrollments),
}));

export const moduleSupervisorsRelations = relations(moduleSupervisors, ({ one }) => ({
  module: one(modules, { fields: [moduleSupervisors.moduleId], references: [modules.id] }),
  user: one(users, { fields: [moduleSupervisors.userId], references: [users.id] }),
}));

export const moduleSessionsRelations = relations(moduleSessions, ({ one }) => ({
  module: one(modules, { fields: [moduleSessions.moduleId], references: [modules.id] }),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  student: one(users, { fields: [enrollments.studentId], references: [users.id] }),
  module: one(modules, { fields: [enrollments.moduleId], references: [modules.id] }),
}));

export const hourAdjustmentsRelations = relations(hourAdjustments, ({ one }) => ({
  student: one(users, { fields: [hourAdjustments.studentId], references: [users.id] }),
  createdBy: one(users, { fields: [hourAdjustments.createdById], references: [users.id] }),
}));

export const certificatesRelations = relations(certificates, ({ one }) => ({
  student: one(users, { fields: [certificates.studentId], references: [users.id] }),
  module: one(modules, { fields: [certificates.moduleId], references: [modules.id] }),
}));

// ─── Begrenzung fehlgeschlagener Versuche ───────────────────────────────────

/**
 * Zähler für Login- und Passwort-Anfragen. Liegt in D1, weil Worker-Instanzen
 * keinen gemeinsamen Arbeitsspeicher haben. Der Schlüssel ist ein SHA-256-Hash
 * (keine E-Mail-Adressen oder IPs im Klartext).
 */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
});
