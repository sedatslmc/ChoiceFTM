import "server-only";

import { cache } from "react";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolYear } from "@/db/schema";
import {
  insufficientlyAssigned, isSuccessful, LIVE_LEAD_MINUTES, moduleFinished, openMinutes, quota, trafficLight,
  withinParallelLimit, type Light, type ModuleSpan,
} from "./rules";
import { cohortOf, gradeOf, LAST_GRADE, parseClasses } from "./classes";
import type { Category, CategoryOption } from "./categories";
import type { ModuleKind } from "./module-kinds";
import { compareRooms, type Room } from "./locations";
import { addDays, utcToZoned, zonedToUtc } from "./time";
import { fullName, NAME_PREFIX } from "./utils";
import { attendanceVisible, getNow } from "./clock";

/**
 * Lesende Abfragen. Summen (Stunden, Quoten) rechnet die Datenbank in wenigen
 * Abfragen aus; die Bewertung (Ampel, Erfolg) übernimmt src/lib/rules.ts.
 */

/** Modulkategorien in der von der Administration gewählten Reihenfolge. */
/** Alle Räume (HTL Dornbirn, WIFI), natürlich sortiert. */
export const getRooms = cache(async (): Promise<Room[]> => {
  const rows = await (await getDb()).select({ id: schema.rooms.id, place: schema.rooms.place, name: schema.rooms.name }).from(schema.rooms);
  return rows.sort((a, b) => compareRooms(a.name, b.name));
});

export const getCategories = cache(async (): Promise<CategoryOption[]> =>
  (await getDb())
    .select({
      key: schema.categories.key,
      label: schema.categories.label,
      highlight: schema.categories.highlight,
      icon: schema.categories.icon,
      color: schema.categories.color,
    })
    .from(schema.categories)
    .orderBy(asc(schema.categories.sort), asc(schema.categories.label)),
);

export const getYears = cache(async () =>
  (await getDb()).select().from(schema.schoolYears).orderBy(desc(schema.schoolYears.startDate)),
);

export const getActiveYear = cache(async (): Promise<SchoolYear | null> => {
  const years = await getYears();
  return years.find((y) => y.active) ?? years[0] ?? null;
});

/** Klassen, aus denen Schüler bei der Registrierung wählen (aktives Schuljahr). */
export async function registrationClasses(): Promise<string[]> {
  return parseClasses((await getActiveYear())?.classes);
}

/** Schuljahr aus ?jahr=… (für die Historie) oder das aktive. */
export async function yearFromParam(id: string | undefined): Promise<SchoolYear | null> {
  const years = await getYears();
  return (id && years.find((y) => y.id === id)) || (await getActiveYear());
}

// Module ──────────────────────────────────────────────────────────────────────

export type ModuleRow = ModuleIconCols & {
  id: string;
  number: number;
  title: string;
  category: Category;
  description: string;
  partner: string | null;
  location: string;
  startDate: string;
  endDate: string;
  schedule: string;
  minParticipants: number;
  maxParticipants: number;
  costCents: number | null;
  registrationStart: number | null;
  registrationEnd: number | null;
  /** Klassenstufen, z. B. "5" oder "3,4"; null = alle */
  grades: string | null;
  teacherId: string;
  /** Alle Lehrpersonen, z. B. "Thomas Lehrer, Katharina Berger" */
  teacherName: string;
  primaryTeacherName: string;
  /** Weitere verantwortliche Lehrpersonen (ohne `teacherId`) */
  coTeacherIds: string[];
  coTeachers: { id: string; name: string }[];
  enrolled: number;
  sessionCount: number;
  plannedMinutes: number;
  nextSession: number | null;
  kind: ModuleKind;
};

/** SQL für den Anzeigenamen wie fullName(): ohne Vornamen "Prof. Nachname". */
function nameSql(alias: "u" | "c") {
  return sql.raw(`CASE WHEN trim(${alias}.first_name) = '' THEN '${NAME_PREFIX} ' || ${alias}.last_name ELSE ${alias}.first_name || ' ' || ${alias}.last_name END`);
/** Unterrichtet `teacherId` das Modul `m` (verantwortlich oder als weitere Lehrperson)? */
function teaches(teacherId: string) {
  return sql`(m.teacher_id = ${teacherId} OR EXISTS (SELECT 1 FROM module_teachers mt WHERE mt.module_id = m.id AND mt.user_id = ${teacherId}))`;
}
/** Weitere Lehrpersonen des Moduls `m` als "id\tName" je Zeile (null = keine) bzw. ihre Namen mit Komma. */
const CO_RAW = sql`(SELECT group_concat(mt.user_id || char(9) || c.first_name || ' ' || c.last_name, char(10)) FROM module_teachers mt JOIN users c ON c.id = mt.user_id WHERE mt.module_id = m.id)`;
const CO_NAMES = sql`(SELECT group_concat(c.first_name || ' ' || c.last_name, ', ') FROM module_teachers mt JOIN users c ON c.id = mt.user_id WHERE mt.module_id = m.id)`;
function parseCoTeachers(raw: string | null) {
  const coTeachers = (raw ? raw.split("\n") : []).map((line) => {
    const [id = "", name = ""] = line.split("\t");
    return { id, name };
  });
  return { coTeachers, coTeacherIds: coTeachers.map((t) => t.id) };
}

/** Weitere Lehrpersonen eines Moduls (ohne die verantwortliche in `modules.teacher_id`). */
export async function moduleCoTeachers(moduleId: string) {
  return (await getDb())
    .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
    .from(schema.moduleTeachers)
    .innerJoin(schema.users, eq(schema.users.id, schema.moduleTeachers.userId))
    .where(eq(schema.moduleTeachers.moduleId, moduleId))
    .orderBy(asc(schema.users.lastName), asc(schema.users.firstName));
}

export async function listModules(yearId: string, opts: { teacherId?: string } = {}): Promise<ModuleRow[]> {
  const teacherFilter = opts.teacherId ? sql`AND ${teaches(opts.teacherId)}` : sql``;
  const rows = await (await getDb()).all<Omit<ModuleRow, "coTeachers" | "coTeacherIds"> & { coRaw: string | null }>(sql`
    SELECT m.id, m.number, m.title, m.category, m.icon, k.icon AS categoryIcon, k.color, m.description, m.partner, m.location, m.start_date AS startDate, m.end_date AS endDate,
           m.schedule, m.min_participants AS minParticipants, m.max_participants AS maxParticipants,
           m.cost_cents AS costCents, m.registration_start AS registrationStart, m.registration_end AS registrationEnd,
           m.grades, m.kind, m.teacher_id AS teacherId, m.co_teacher_id AS coTeacherId,
           ${nameSql("u")} AS primaryTeacherName,
           ${nameSql("c")} AS coTeacherName,
           ${nameSql("u")} || coalesce(' & ' || ${nameSql("c")}, '') AS teacherName,
           m.grades, m.kind, m.teacher_id AS teacherId, ${CO_RAW} AS coRaw,
           u.first_name || ' ' || u.last_name AS primaryTeacherName,
           u.first_name || ' ' || u.last_name || coalesce(', ' || ${CO_NAMES}, '') AS teacherName,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           (SELECT count(*) FROM sessions s WHERE s.module_id = m.id) AS sessionCount,
           (SELECT coalesce(sum(s.duration_minutes), 0) FROM sessions s WHERE s.module_id = m.id) AS plannedMinutes,
           (SELECT min(s.starts_at) FROM sessions s WHERE s.module_id = m.id AND s.starts_at >= ${await getNow()}) AS nextSession
    FROM modules m JOIN users u ON u.id = m.teacher_id
    LEFT JOIN categories k ON k.key = m.category
    WHERE m.school_year_id = ${yearId} ${teacherFilter}
    ORDER BY m.number`);
  return rows.map(({ coRaw, ...r }) => ({ ...r, ...parseCoTeachers(coRaw) }));
}

/** Kalendertage (Schulzeit) aller Termine je Modul eines Schuljahres, für den Datumsfilter. */
export async function moduleSessionDays(yearId: string): Promise<Map<string, Set<string>>> {
  const rows = await (await getDb()).all<{ moduleId: string; startsAt: number }>(sql`
    SELECT s.module_id AS moduleId, s.starts_at AS startsAt
    FROM sessions s JOIN modules m ON m.id = s.module_id
    WHERE m.school_year_id = ${yearId}`);
  const days = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = days.get(r.moduleId) ?? new Set<string>();
    set.add(utcToZoned(new Date(r.startsAt)).day);
    days.set(r.moduleId, set);
  }
  return days;
}

export async function getModule(id: string) {
  const mod = await (await getDb()).query.modules.findFirst({
    where: eq(schema.modules.id, id),
    with: { teacher: true, schoolYear: true },
  });
  if (!mod) return undefined;
  const coTeachers = await moduleCoTeachers(id);
  return { ...mod, coTeachers, coTeacherIds: coTeachers.map((t) => t.id) };
}

export type SessionRow = { id: string; startsAt: number; durationMinutes: number; recorded: number; present: number };

/** Termine eines Moduls mit Anzahl erfasster und anwesender Teilnehmer. */
export async function moduleSessions(moduleId: string): Promise<SessionRow[]> {
  return (await getDb()).all<SessionRow>(sql`
    SELECT s.id, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes,
           count(a.student_id) AS recorded, coalesce(sum(a.present), 0) AS present
    FROM sessions s LEFT JOIN attendances a ON a.session_id = s.id AND ${await attendanceVisible()}
    WHERE s.module_id = ${moduleId}
    GROUP BY s.id ORDER BY s.starts_at`);
}

// Stunden und Quoten ─────────────────────────────────────────────────────────

type RawEnrollmentStats = ModuleIconCols & {
  studentId: string;
  moduleId: string;
  schoolYearId: string;
  number: number;
  title: string;
  teacherName: string;
  startDate: string;
  endDate: string;
  plannedMinutes: number;
  heldMinutes: number;
  presentMinutes: number;
  lastSessionStart: number | null;
};

export type EnrollmentStats = RawEnrollmentStats & { quota: number | null; light: Light; finished: boolean; successful: boolean };

/**
 * Pro Anmeldung: geplante, stattgefundene (Anwesenheit erfasst) und besuchte Minuten.
 * Gefiltert nach Schuljahr und optional Schüler bzw. Modul.
 */
export async function enrollmentStats(
  /** null = alle Schuljahre (Schullaufbahn) */
  yearId: string | null,
  filter: { studentId?: string; moduleId?: string } = {},
): Promise<EnrollmentStats[]> {
  const where = [
    yearId ? sql`m.school_year_id = ${yearId}` : sql`1 = 1`,
    filter.studentId ? sql`e.student_id = ${filter.studentId}` : undefined,
    filter.moduleId ? sql`e.module_id = ${filter.moduleId}` : undefined,
  ].filter(Boolean);
  const rows = await (await getDb()).all<RawEnrollmentStats>(sql`
    SELECT e.student_id AS studentId, e.module_id AS moduleId, m.school_year_id AS schoolYearId, m.number, m.title,
           m.icon, k.icon AS categoryIcon, k.color,
           ${nameSql("u")} AS teacherName, m.start_date AS startDate, m.end_date AS endDate,
           coalesce(sum(s.duration_minutes), 0) AS plannedMinutes,
           coalesce(sum(CASE WHEN a.student_id IS NOT NULL THEN s.duration_minutes END), 0) AS heldMinutes,
           coalesce(sum(CASE WHEN a.present = 1 THEN s.duration_minutes END), 0) AS presentMinutes,
           max(s.starts_at) AS lastSessionStart
    FROM enrollments e
    JOIN modules m ON m.id = e.module_id
    JOIN users u ON u.id = m.teacher_id
    LEFT JOIN categories k ON k.key = m.category
    LEFT JOIN sessions s ON s.module_id = e.module_id
    LEFT JOIN attendances a ON a.session_id = s.id AND a.student_id = e.student_id AND ${await attendanceVisible()}
    WHERE ${sql.join(where, sql` AND `)}
    GROUP BY e.id ORDER BY m.number`);
  const now = await getNow();
  return rows.map((r) => {
    const q = quota(r.presentMinutes, r.heldMinutes);
    const finished = moduleFinished(r.lastSessionStart, now);
    return { ...r, quota: q, light: trafficLight(q), finished, successful: isSuccessful(q, finished) };
  });
}

export type StudentTotals = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  className: string | null;
  modules: number;
  plannedMinutes: number;
  heldMinutes: number;
  completedMinutes: number;
  openMinutes: number;
  quota: number | null;
  light: Light;
  insufficient: boolean;
};

/** Stundenübersicht aller Schüler eines Schuljahres mit ihrer damaligen Klasse (eine Abfrage). Abgänger zählen in ihren Jahren mit. */
export async function studentTotals(year: SchoolYear): Promise<StudentTotals[]> {
  const rows = await (await getDb()).all<Omit<StudentTotals, "openMinutes" | "quota" | "light" | "insufficient">>(sql`
    SELECT u.id, u.first_name AS firstName, u.last_name AS lastName, u.email,
           coalesce(ch.class_name, u.class_name) AS className,
           count(DISTINCT e.module_id) AS modules,
           coalesce(sum(s.duration_minutes), 0) AS plannedMinutes,
           coalesce(sum(CASE WHEN a.student_id IS NOT NULL THEN s.duration_minutes END), 0) AS heldMinutes,
           coalesce(sum(CASE WHEN a.present = 1 THEN s.duration_minutes END), 0) AS completedMinutes
    FROM users u
    LEFT JOIN class_history ch ON ch.student_id = u.id AND ch.school_year_id = ${year.id}
    LEFT JOIN enrollments e ON e.student_id = u.id
      AND e.module_id IN (SELECT id FROM modules WHERE school_year_id = ${year.id})
    LEFT JOIN sessions s ON s.module_id = e.module_id
    LEFT JOIN attendances a ON a.session_id = s.id AND a.student_id = u.id AND ${await attendanceVisible()}
    WHERE u.role = 'STUDENT' AND u.active = 1
    GROUP BY u.id ORDER BY u.class_name, u.last_name, u.first_name`);
  return rows.map((r) => {
    const q = quota(r.completedMinutes, r.heldMinutes);
    return {
      ...r,
      openMinutes: openMinutes(year.targetHours, r.completedMinutes),
      quota: q,
      light: trafficLight(q),
      insufficient: insufficientlyAssigned(r.plannedMinutes, year.targetHours),
    };
  });
}

export type Participant = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  className: string | null;
  enrolledAt: number;
};

export async function moduleParticipants(moduleId: string): Promise<Participant[]> {
  return (await getDb())
    .select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      email: schema.users.email,
      className: schema.users.className,
      enrolledAt: sql<number>`${schema.enrollments.createdAt}`,
    })
    .from(schema.enrollments)
    .innerJoin(schema.users, eq(schema.users.id, schema.enrollments.studentId))
    .where(eq(schema.enrollments.moduleId, moduleId))
    .orderBy(asc(schema.users.className), asc(schema.users.lastName), asc(schema.users.firstName));
}

/** Kommende Termine (für Dashboards), optional nur eigene Module bzw. eigene Anmeldungen. */
/** Icon-Felder eines Moduls (siehe moduleIcon in src/lib/icons.tsx). */
export type ModuleIconCols = { icon: string | null; categoryIcon: string | null; color: string | null };
export type UpcomingSessionRow = { id: string; moduleId: string; title: string; location: string; startsAt: number; durationMinutes: number } & ModuleIconCols;

export async function upcomingSessions(yearId: string, opts: { teacherId?: string; studentId?: string }, limit = 6) {
  const extra = opts.teacherId
    ? sql`AND ${teaches(opts.teacherId)}`
    : opts.studentId
      ? sql`AND m.id IN (SELECT module_id FROM enrollments WHERE student_id = ${opts.studentId})`
      : sql``;
  return (await getDb()).all<UpcomingSessionRow>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.icon, k.icon AS categoryIcon, k.color, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
    FROM sessions s JOIN modules m ON m.id = s.module_id LEFT JOIN categories k ON k.key = m.category
    WHERE m.school_year_id = ${yearId} AND s.starts_at >= ${await getNow()} ${extra}
    ORDER BY s.starts_at LIMIT ${limit}`);
}

/** Vergangene Termine eigener Module, bei denen noch nicht für alle Teilnehmer Anwesenheit erfasst ist. */
export async function openAttendanceChecks(yearId: string, teacherId?: string) {
  const extra = teacherId ? sql`AND ${teaches(teacherId)}` : sql``;
  const visible = await attendanceVisible();
  return (await getDb()).all<{ id: string; moduleId: string; title: string; startsAt: number; enrolled: number; recorded: number } & ModuleIconCols>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.icon, k.icon AS categoryIcon, k.color, s.starts_at AS startsAt,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible}) AS recorded
    FROM sessions s JOIN modules m ON m.id = s.module_id LEFT JOIN categories k ON k.key = m.category
    WHERE m.school_year_id = ${yearId} AND s.starts_at <= ${await getNow()} ${extra}
      AND (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) > (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible})
    ORDER BY s.starts_at DESC LIMIT 50`);
}

export async function countUsers() {
  return (await getDb()).all<{ role: string; n: number }>(sql`SELECT role, count(*) AS n FROM users WHERE active = 1 GROUP BY role`);
}

export async function isEnrolled(studentId: string, moduleId: string): Promise<boolean> {
  const row = await (await getDb())
    .select({ id: schema.enrollments.id })
    .from(schema.enrollments)
    .where(and(eq(schema.enrollments.studentId, studentId), eq(schema.enrollments.moduleId, moduleId)))
    .limit(1);
  return row.length > 0;
}

export type Clash = { moduleId: string; otherTitle: string; startsAt: number };

/**
 * Module des Schuljahres, deren kommende Termine sich mit Terminen eines Moduls
 * überschneiden, für das der Schüler schon angemeldet ist (je Modul die erste Überschneidung).
 * Gleiche Regel wie sessionsOverlap() in src/lib/rules.ts.
 */
export async function studentClashes(studentId: string, yearId: string, at?: number): Promise<Map<string, Clash>> {
  const now = at ?? (await getNow());
  const rows = await (await getDb()).all<Clash>(sql`
    SELECT s1.module_id AS moduleId, m2.title AS otherTitle, min(s1.starts_at) AS startsAt
    FROM enrollments e
    JOIN modules m2 ON m2.id = e.module_id
    JOIN sessions s2 ON s2.module_id = e.module_id AND s2.starts_at >= ${now - 86400000}
    JOIN sessions s1 ON s1.module_id <> s2.module_id
      AND s1.starts_at < s2.starts_at + s2.duration_minutes * 60000
      AND s2.starts_at < s1.starts_at + s1.duration_minutes * 60000
    JOIN modules m1 ON m1.id = s1.module_id
    WHERE e.student_id = ${studentId} AND m1.school_year_id = ${yearId} AND s1.starts_at >= ${now}
    GROUP BY s1.module_id`);
  return new Map(rows.map((r) => [r.moduleId, r]));
}

export type LiveSession = { id: string; moduleId: string; title: string; location: string; startsAt: number; durationMinutes: number };

/** Termine eigener Module, die gerade laufen (ab 15 Minuten vor Beginn bis zum Ende). */
export async function liveSessions(teacherId: string, at?: number): Promise<LiveSession[]> {
  const now = at ?? (await getNow());
  return (await getDb()).all<LiveSession>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
    FROM sessions s JOIN modules m ON m.id = s.module_id
    WHERE ${teaches(teacherId)}
      AND s.starts_at - ${LIVE_LEAD_MINUTES * 60000} <= ${now}
      AND s.starts_at + s.duration_minutes * 60000 >= ${now}
    ORDER BY s.starts_at`);
}

// Anmeldelimit ────────────────────────────────────────────────────────────────

/** Zeitraum (erster bis letzter Termintag) jedes Moduls des Schuljahres mit Terminen. */
export async function moduleSpans(yearId: string): Promise<Map<string, ModuleSpan>> {
  const rows = await (await getDb()).all<{ moduleId: string; first: number; last: number }>(sql`
    SELECT s.module_id AS moduleId, min(s.starts_at) AS first, max(s.starts_at) AS last
    FROM sessions s JOIN modules m ON m.id = s.module_id
    WHERE m.school_year_id = ${yearId}
    GROUP BY s.module_id`);
  return new Map(
    rows.map((r) => [r.moduleId, { firstDay: utcToZoned(new Date(r.first)).day, lastDay: utcToZoned(new Date(r.last)).day }]),
  );
}

/**
 * Module, zu denen sich der Schüler wegen des Anmeldelimits nicht selbst anmelden
 * kann (er besucht in ihrem Zeitraum schon `limit` Module gleichzeitig).
 */
export async function studentLimitBlocks(studentId: string, year: Pick<SchoolYear, "id" | "maxParallelModules">): Promise<Set<string>> {
  const [spans, mine] = await Promise.all([
    moduleSpans(year.id),
    (await getDb())
      .select({ id: schema.enrollments.moduleId })
      .from(schema.enrollments)
      .where(eq(schema.enrollments.studentId, studentId)),
  ]);
  const enrolled = new Set(mine.map((e) => e.id));
  const booked = [...enrolled].map((id) => spans.get(id)).filter((s): s is ModuleSpan => !!s);
  const blocked = new Set<string>();
  for (const [id, span] of spans)
    if (!enrolled.has(id) && !withinParallelLimit(booked, span, year.maxParallelModules)) blocked.add(id);
  return blocked;
}

/** Gibt es für einen Termin des Moduls schon erfasste Anwesenheit? */
export async function moduleHasAttendance(moduleId: string): Promise<boolean> {
  const rows = await (await getDb())
    .select({ id: schema.attendances.sessionId })
    .from(schema.attendances)
    .innerJoin(schema.sessions, eq(schema.sessions.id, schema.attendances.sessionId))
    .where(and(eq(schema.sessions.moduleId, moduleId), eq(schema.attendances.simulated, false)))
    .limit(1);
  return rows.length > 0;
}

// Klassenvorstände ─────────────────────────────────────────────────────────────

/** Klassen, deren Klassenvorstand diese Lehrperson ist (natürlich sortiert). */
export const headedClasses = cache(async (teacherId: string): Promise<string[]> => {
  const rows = await (await getDb())
    .select({ className: schema.classHeads.className })
    .from(schema.classHeads)
    .where(eq(schema.classHeads.teacherId, teacherId));
  return rows.map((r) => r.className).sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
});

/** Alle Klassenvorstände: Klasse → Lehrperson. */
export async function classHeadList(): Promise<Map<string, { teacherId: string; teacherName: string }>> {
  const rows = await (await getDb())
    .select({ className: schema.classHeads.className, teacherId: schema.users.id, first: schema.users.firstName, last: schema.users.lastName })
    .from(schema.classHeads)
    .innerJoin(schema.users, eq(schema.users.id, schema.classHeads.teacherId));
  return new Map(rows.map((r) => [r.className, { teacherId: r.teacherId, teacherName: fullName({ firstName: r.first, lastName: r.last }) }]));
}

// Klassenhistorie und Schullaufbahn ────────────────────────────────────────────

/**
 * Aktuelle Klasse eines Schülers für das aktive Schuljahr in der Historie festhalten
 * (bei Registrierung, Import und wenn die Administration die Klasse ändert).
 */
export async function recordClasses(entries: { studentId: string; className: string | null }[]): Promise<void> {
  const year = await getActiveYear();
  const rows = entries.filter((e): e is { studentId: string; className: string } => Boolean(e.className));
  if (!year || !rows.length) return;
  const db = await getDb();
  // D1: höchstens 100 Parameter pro Anweisung → Pakete zu 20 Zeilen (4 Werte je Zeile)
  for (let i = 0; i < rows.length; i += 20)
    await db
      .insert(schema.classHistory)
      .values(
        rows
          .slice(i, i + 20)
          .map((r) => ({ studentId: r.studentId, schoolYearId: year.id, className: r.className, cohort: cohortOf(r.className, year.endDate) })),
      )
      .onConflictDoUpdate({
        target: [schema.classHistory.studentId, schema.classHistory.schoolYearId],
        set: { className: sql`excluded.class_name`, cohort: sql`excluded.cohort` },
      });
}

export type CareerYear = {
  year: SchoolYear;
  className: string | null;
  /** Jahrgang, z. B. "27" */
  cohort: string | null;
  modules: EnrollmentStats[];
  plannedMinutes: number;
  presentMinutes: number;
};

/**
 * Schullaufbahn eines Schülers: jedes Schuljahr mit Klasse, Modulen und besuchten
 * Stunden, ältestes zuerst. So sieht man in der 5. Klasse alle drei Jahre.
 */
export async function studentCareer(student: { id: string; className: string | null }): Promise<CareerYear[]> {
  const [years, classRows, stats] = await Promise.all([
    getYears(),
    (await getDb()).select().from(schema.classHistory).where(eq(schema.classHistory.studentId, student.id)),
    enrollmentStats(null, { studentId: student.id }),
  ]);
  const classByYear = new Map(classRows.map((r) => [r.schoolYearId, r.className]));
  const cohortByYear = new Map(classRows.map((r) => [r.schoolYearId, r.cohort]));
  return [...years]
    .reverse()
    .map((year) => {
      const modules = stats.filter((s) => s.schoolYearId === year.id);
      const className = classByYear.get(year.id) ?? (year.active ? student.className : null);
      return {
        year,
        className,
        cohort: cohortByYear.get(year.id) ?? cohortOf(className, year.endDate),
        modules,
        plannedMinutes: modules.reduce((n, s) => n + s.plannedMinutes, 0),
        presentMinutes: modules.reduce((n, s) => n + s.presentMinutes, 0),
      };
    })
    .filter((c) => c.year.active || c.modules.length > 0 || classByYear.has(c.year.id));
}

export type PromotionPlan = {
  previousYear: SchoolYear | null;
  /** Schüler, die in diesem Schuljahr schon eine Klasse haben (neu registriert oder schon übernommen) */
  done: number;
  /** aufsteigen: Jahrgang → Anzahl, z. B. 3 → 20 (aus der 3. in die 4. Klasse) */
  moving: Map<number, number>;
  /** nach der 5. Klasse fertig */
  graduating: number;
  /** ohne Klasse oder ohne Jahrgang im Namen: bleiben unverändert */
  unknown: number;
};

/** Vorschau für den Schuljahreswechsel in `year` (siehe promoteClassesAction). */
export async function promotionPlan(year: SchoolYear): Promise<PromotionPlan> {
    const years = await getYears();
  const previousYear = years.find((y) => y.startDate < year.startDate) ?? null;
  const db = await getDb();
  const students = await db
    .select({ id: schema.users.id, className: schema.users.className })
    .from(schema.users)
    .where(and(eq(schema.users.role, "STUDENT"), eq(schema.users.active, true)));
  const placed = new Set(
    (await db.select({ id: schema.classHistory.studentId }).from(schema.classHistory).where(eq(schema.classHistory.schoolYearId, year.id))).map((r) => r.id),
  );
  const plan: PromotionPlan = { previousYear, done: 0, moving: new Map(), graduating: 0, unknown: 0 };
  for (const s of students) {
    if (placed.has(s.id)) plan.done++;
    else {
      const g = gradeOf(s.className);
      if (g === null) plan.unknown++;
      else if (g >= LAST_GRADE) plan.graduating++;
      else plan.moving.set(g, (plan.moving.get(g) ?? 0) + 1);
    }
  }
  return plan;
}

/** Klasse eines Schülers in einem bestimmten Schuljahr (für Bestätigungen früherer Jahre). */
export async function classInYear(student: { id: string; className: string | null }, yearId: string): Promise<string | null> {
  const row = await (await getDb()).query.classHistory.findFirst({
    where: and(eq(schema.classHistory.studentId, student.id), eq(schema.classHistory.schoolYearId, yearId)),
  });
  return row?.className ?? student.className;
}

// Administration ──────────────────────────────────────────────────────────────

export type MissingAttendance = { moduleId: string; title: string; teacherName: string; sessions: number; oldestSessionId: string; oldestStartsAt: number };

/** Je Modul: vergangene Termine, bei denen nicht für alle Teilnehmer Anwesenheit eingetragen ist (älteste zuerst verlinkt). */
export async function missingAttendanceByModule(yearId: string): Promise<MissingAttendance[]> {
  const visible = await attendanceVisible();
  const rows = await (await getDb()).all<{ moduleId: string; title: string; teacherName: string; sessionId: string; startsAt: number }>(sql`
    SELECT m.id AS moduleId, m.title, ${nameSql("u")} AS teacherName, s.id AS sessionId, s.starts_at AS startsAt
    FROM sessions s JOIN modules m ON m.id = s.module_id JOIN users u ON u.id = m.teacher_id
    WHERE m.school_year_id = ${yearId} AND s.starts_at + s.duration_minutes * 60000 <= ${await getNow()}
      AND (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) > (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible})
    ORDER BY s.starts_at`);
  const byModule = new Map<string, MissingAttendance>();
  for (const r of rows) {
    const hit = byModule.get(r.moduleId);
    if (hit) hit.sessions++;
    else byModule.set(r.moduleId, { moduleId: r.moduleId, title: r.title, teacherName: r.teacherName, sessions: 1, oldestSessionId: r.sessionId, oldestStartsAt: r.startsAt });
  }
  return [...byModule.values()].sort((a, b) => b.sessions - a.sessions);
}

export type TodaySession = {
  id: string;
  moduleId: string;
  title: string;
  location: string;
  teacherName: string;
  startsAt: number;
  durationMinutes: number;
  enrolled: number;
  recorded: number;
};

/** Alle Termine eines Schultages (für die Übersicht der Administration). */
export async function sessionsOnDay(yearId: string, day: string): Promise<TodaySession[]> {
  const from = zonedToUtc(day, "00:00").getTime();
  const to = zonedToUtc(addDays(day, 1), "00:00").getTime();
  return (await getDb()).all<TodaySession>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes,
           ${nameSql("u")} || coalesce(' & ' || ${nameSql("c")}, '') AS teacherName,
           u.first_name || ' ' || u.last_name || coalesce(', ' || ${CO_NAMES}, '') AS teacherName,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${await attendanceVisible()}) AS recorded
    FROM sessions s JOIN modules m ON m.id = s.module_id JOIN users u ON u.id = m.teacher_id
    WHERE m.school_year_id = ${yearId} AND s.starts_at >= ${from} AND s.starts_at < ${to}
    ORDER BY s.starts_at, m.title`);
}

/** Anmeldungen (Schüler → Modulbeginn) eines Schuljahres, z. B. um Schüler ohne Modul in einem Semester zu finden. */
export async function enrollmentStarts(yearId: string): Promise<{ studentId: string; moduleId: string; startDate: string; endDate: string }[]> {
  return (await getDb()).all(sql`
    SELECT e.student_id AS studentId, e.module_id AS moduleId, m.start_date AS startDate, m.end_date AS endDate
    FROM enrollments e JOIN modules m ON m.id = e.module_id
    WHERE m.school_year_id = ${yearId}`);
// Stundenplan ─────────────────────────────────────────────────────────────────

export type TimetableScope = { studentId: string } | { teacherId: string } | { className: string } | { all: true };

export type TimetableSession = {
  id: string;
  moduleId: string;
  title: string;
  category: string;
  location: string;
  teacherName: string;
  teacherId: string;
  coTeacherIds: string[];
  startsAt: number;
  durationMinutes: number;
  /** Nur im Stundenplan eines Schülers: 1 = anwesend, 0 = abwesend, null = (noch) nicht erfasst */
  present: number | null;
  kind: ModuleKind;
  /** Für das Icon des Moduls (siehe moduleIcon in src/lib/icons.tsx) */
  icon: string | null;
  categoryIcon: string | null;
  color: string | null;
};

function timetableFilter(scope: TimetableScope) {
  if ("studentId" in scope) return sql`AND m.id IN (SELECT module_id FROM enrollments WHERE student_id = ${scope.studentId})`;
  if ("teacherId" in scope) return sql`AND ${teaches(scope.teacherId)}`;
  if ("className" in scope)
    return sql`AND m.id IN (SELECT e.module_id FROM enrollments e JOIN users st ON st.id = e.student_id WHERE st.class_name = ${scope.className})`;
  return sql``;
}

/** Alle Termine im Zeitraum [from, to) für den Stundenplan (eigene, einer Klasse oder alle). */
export async function timetableSessions(scope: TimetableScope, from: number, to: number): Promise<TimetableSession[]> {
  const present =
    "studentId" in scope
      ? sql`(SELECT a.present FROM attendances a WHERE a.session_id = s.id AND a.student_id = ${scope.studentId} AND ${await attendanceVisible()})`
      : sql`NULL`;
  return (await getDb()).all<TimetableSession>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.category, m.location, m.teacher_id AS teacherId, m.co_teacher_id AS coTeacherId,
           ${nameSql("u")} || coalesce(' & ' || ${nameSql("c")}, '') AS teacherName,
  const rows = await (await getDb()).all<Omit<TimetableSession, "coTeacherIds"> & { coRaw: string | null }>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.category, m.location, m.teacher_id AS teacherId, ${CO_RAW} AS coRaw,
           u.first_name || ' ' || u.last_name || coalesce(', ' || ${CO_NAMES}, '') AS teacherName,
           s.starts_at AS startsAt, s.duration_minutes AS durationMinutes, ${present} AS present, m.kind,
           m.icon, k.icon AS categoryIcon, k.color
    FROM sessions s JOIN modules m ON m.id = s.module_id JOIN users u ON u.id = m.teacher_id
    LEFT JOIN categories k ON k.key = m.category
    WHERE s.starts_at >= ${from} AND s.starts_at < ${to} ${timetableFilter(scope)}
    ORDER BY s.starts_at, m.title`);
  return rows.map(({ coRaw, ...r }) => ({ ...r, coTeacherIds: parseCoTeachers(coRaw).coTeacherIds }));
}

/** Erster Termin ab `after` (für „Nächster Termin am …“, wenn eine Woche leer ist). */
export async function nextTimetableSession(scope: TimetableScope, after: number): Promise<number | null> {
  const [row] = await (await getDb()).all<{ startsAt: number }>(sql`
    SELECT s.starts_at AS startsAt FROM sessions s JOIN modules m ON m.id = s.module_id
    WHERE s.starts_at >= ${after} ${timetableFilter(scope)} ORDER BY s.starts_at LIMIT 1`);
  return row?.startsAt ?? null;
}

/** Alle Termine (Beginn, Dauer) mehrerer Module, z. B. um zu zeigen, wann die eigenen Module stattfinden. */
export async function sessionsOfModules(moduleIds: string[]): Promise<Map<string, { startsAt: number; durationMinutes: number }[]>> {
  const out = new Map<string, { startsAt: number; durationMinutes: number }[]>();
  if (!moduleIds.length) return out;
  // D1 erlaubt höchstens 100 Parameter pro Abfrage
  const rows = await (await getDb()).all<{ moduleId: string; startsAt: number; durationMinutes: number }>(sql`
    SELECT module_id AS moduleId, starts_at AS startsAt, duration_minutes AS durationMinutes
    FROM sessions WHERE module_id IN (${sql.join(moduleIds.slice(0, 90).map((id) => sql`${id}`), sql`, `)})
    ORDER BY starts_at`);
  for (const r of rows) out.set(r.moduleId, [...(out.get(r.moduleId) ?? []), { startsAt: r.startsAt, durationMinutes: r.durationMinutes }]);
  return out;
}
