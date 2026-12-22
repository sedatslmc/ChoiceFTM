import "server-only";

import { cache } from "react";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolYear } from "@/db/schema";
import {
  insufficientlyAssigned, isSuccessful, LIVE_LEAD_MINUTES, moduleFinished, openMinutes, quota, trafficLight,
  semesterNumbers, withinParallelLimit, creditedMinutesSql, type Light, type ModuleSpan, type Semester,
} from "./rules";
import { cohortOf, gradeOf, LAST_GRADE, parseClasses } from "./classes";
import type { Category, CategoryOption } from "./categories";
import type { ModuleKind } from "./module-kinds";
import { compareRooms, type Room } from "./locations";
import { addDays, utcToZoned, zonedToUtc } from "./time";
import { fullName, NAME_PREFIX } from "./utils";
import { attendanceVisible, getNow, isSimulatedSession, simulatedAbsent, simulatedAbsentSql, simulatedSessionSql } from "./clock";
import { memo } from "./memo";

/** Angerechnete Minuten eines Termins (ganze Unterrichtsstunden), siehe creditedMinutes in rules.ts. */
const CREDITED = sql.raw(creditedMinutesSql("s.duration_minutes"));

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
  /** Angezeigte Nummer: je Semester ab 1 (siehe semesterNumbers) */
  number: number;
  semester: Semester;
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
  /** Beginn des ersten Termins (ms), für die Nachmeldung bis Modulbeginn */
  firstSession: number | null;
  kind: ModuleKind;
};

/** SQL für den Anzeigenamen wie fullName(): ohne Vornamen "Prof. Nachname". */
function nameSql(alias: "u" | "c") {
  return sql.raw(`CASE WHEN trim(${alias}.first_name) = '' THEN '${NAME_PREFIX} ' || ${alias}.last_name ELSE ${alias}.first_name || ' ' || ${alias}.last_name END`);
}

/** Unterrichtet `teacherId` das Modul `m` (verantwortlich oder als weitere Lehrperson)? */
function teaches(teacherId: string) {
  return sql`(m.teacher_id = ${teacherId} OR EXISTS (SELECT 1 FROM module_teachers mt WHERE mt.module_id = m.id AND mt.user_id = ${teacherId}))`;
}
/** Weitere Lehrpersonen des Moduls `m` als "id\tName" je Zeile (null = keine) bzw. ihre Namen mit Komma. */
const CO_RAW = sql`(SELECT group_concat(mt.user_id || char(9) || ${nameSql("c")}, char(10)) FROM module_teachers mt JOIN users c ON c.id = mt.user_id WHERE mt.module_id = m.id)`;
const CO_NAMES = sql`(SELECT group_concat(${nameSql("c")}, ', ') FROM module_teachers mt JOIN users c ON c.id = mt.user_id WHERE mt.module_id = m.id)`;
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

/** Angezeigte Nummern aller Module eines Schuljahres (Modul-Id → Semester und Nummer darin). */
export async function moduleNumbers(year: SchoolYear) {
  return memo("moduleNumbers", [year.id, year.startDate, year.endDate, year.semester2Start], async () =>
    semesterNumbers(
      await (await getDb())
        .select({ id: schema.modules.id, number: schema.modules.number, startDate: schema.modules.startDate })
        .from(schema.modules)
        .where(eq(schema.modules.schoolYearId, year.id)),
      year,
    ),
  );
}

/** Module eines Schuljahres, sortiert nach Semester und Nummer, mit Anmelde- und Terminzahlen (zwischengespeichert, siehe memo.ts). */
export async function listModules(yearId: string, opts: { teacherId?: string } = {}): Promise<ModuleRow[]> {
  return memo("listModules", [yearId, opts.teacherId ?? null], () => loadModules(yearId, opts), { timed: true });
}

async function loadModules(yearId: string, opts: { teacherId?: string }): Promise<ModuleRow[]> {
  const teacherFilter = opts.teacherId ? sql`AND ${teaches(opts.teacherId)}` : sql``;
  const rows = await (await getDb()).all<Omit<ModuleRow, "semester" | "coTeachers" | "coTeacherIds"> & { coRaw: string | null }>(sql`
    SELECT m.id, m.number, m.title, m.category, m.icon, k.icon AS categoryIcon, k.color, m.description, m.partner, m.location, m.start_date AS startDate, m.end_date AS endDate,
           m.schedule, m.min_participants AS minParticipants, m.max_participants AS maxParticipants,
           m.cost_cents AS costCents, m.registration_start AS registrationStart, m.registration_end AS registrationEnd,
           m.grades, m.kind, m.teacher_id AS teacherId, ${CO_RAW} AS coRaw,
           ${nameSql("u")} AS primaryTeacherName,
           ${nameSql("u")} || coalesce(', ' || ${CO_NAMES}, '') AS teacherName,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           coalesce(st.n, 0) AS sessionCount, coalesce(st.planned, 0) AS plannedMinutes, st.first AS firstSession,
           (SELECT min(s.starts_at) FROM sessions s WHERE s.module_id = m.id AND s.starts_at >= ${await getNow()}) AS nextSession
    FROM modules m JOIN users u ON u.id = m.teacher_id
    LEFT JOIN categories k ON k.key = m.category
    LEFT JOIN (
      SELECT s.module_id, count(*) AS n, sum(${CREDITED}) AS planned, min(s.starts_at) AS first FROM sessions s
      WHERE s.module_id IN (SELECT id FROM modules WHERE school_year_id = ${yearId}) GROUP BY s.module_id
    ) st ON st.module_id = m.id
    WHERE m.school_year_id = ${yearId} ${teacherFilter}
    ORDER BY m.number`);
  const year = (await getYears()).find((y) => y.id === yearId);
  if (!year) return [];
  const numbers = await moduleNumbers(year);
  return rows
    .map(({ coRaw, ...r }) => ({ ...r, ...numbers.get(r.id)!, ...parseCoTeachers(coRaw) }))
    .sort((a, b) => a.semester - b.semester || a.number - b.number);
}

/** Kalendertage (Schulzeit) aller Termine je Modul eines Schuljahres, für den Datumsfilter. */
export async function moduleSessionDays(yearId: string): Promise<Map<string, Set<string>>> {
  return memo("moduleSessionDays", [yearId], async () => {
    const days = new Map<string, Set<string>>();
    for (const r of (await yearSessions(yearId)).list) {
      const set = days.get(r.moduleId) ?? new Set<string>();
      set.add(utcToZoned(new Date(r.startsAt)).day);
      days.set(r.moduleId, set);
    }
    return days;
  });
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
  const sim = await simulatedSessionSql();
  return (await getDb()).all<SessionRow>(sql`
    SELECT s.id, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes,
           CASE WHEN ${sim} THEN (SELECT count(*) FROM enrollments e WHERE e.module_id = s.module_id)
                ELSE count(a.student_id) END AS recorded,
           CASE WHEN ${sim} THEN (SELECT count(*) FROM enrollments e WHERE e.module_id = s.module_id AND NOT ${simulatedAbsentSql("e.student_id", "e.module_id")})
                ELSE coalesce(sum(a.present), 0) END AS present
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
  const sim = await simulatedSessionSql();
  const simPresent = sql`(${sim} AND NOT ${simulatedAbsentSql("e.student_id", "e.module_id")})`;
  const rows = await (await getDb()).all<RawEnrollmentStats>(sql`
    SELECT e.student_id AS studentId, e.module_id AS moduleId, m.school_year_id AS schoolYearId, m.number, m.title,
           m.icon, k.icon AS categoryIcon, k.color,
           ${nameSql("u")} AS teacherName, m.start_date AS startDate, m.end_date AS endDate,
           coalesce(sum(${CREDITED}), 0) AS plannedMinutes,
           coalesce(sum(CASE WHEN a.student_id IS NOT NULL OR ${sim} THEN ${CREDITED} END), 0) AS heldMinutes,
           coalesce(sum(CASE WHEN a.present = 1 OR ${simPresent} THEN ${CREDITED} END), 0) AS presentMinutes,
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
  // Erst je Modul (geplante und simuliert gehaltene Minuten) und je Anmeldung (erfasste Anwesenheit)
  // zusammenfassen, dann je Schüler. Liest jeden Termin und jede Anwesenheit des Jahres nur einmal
  // statt einmal pro Anmeldung (D1 rechnet nach gelesenen Zeilen ab).
  const rows = await memo("studentTotals", [year.id], async () => {
    const sim = await simulatedSessionSql();
    return (await getDb()).all<Omit<StudentTotals, "openMinutes" | "quota" | "light" | "insufficient">>(sql`
    WITH ym AS (SELECT id FROM modules WHERE school_year_id = ${year.id}),
    ms AS (
      SELECT s.module_id AS mid, sum(${CREDITED}) AS planned, coalesce(sum(CASE WHEN ${sim} THEN ${CREDITED} END), 0) AS sim
      FROM sessions s WHERE s.module_id IN (SELECT id FROM ym) GROUP BY s.module_id
    ),
    att AS (
      SELECT a.student_id AS sid, s.module_id AS mid, sum(${CREDITED}) AS held,
             coalesce(sum(CASE WHEN a.present = 1 THEN ${CREDITED} END), 0) AS done
      FROM sessions s JOIN attendances a ON a.session_id = s.id AND ${await attendanceVisible()}
      WHERE s.module_id IN (SELECT id FROM ym) GROUP BY a.student_id, s.module_id
    ),
    en AS (
      SELECT e.student_id AS sid, count(*) AS modules, sum(coalesce(ms.planned, 0)) AS planned,
             sum(coalesce(att.held, 0) + coalesce(ms.sim, 0)) AS held,
             sum(coalesce(att.done, 0) + CASE WHEN ${simulatedAbsentSql("e.student_id", "e.module_id")} THEN 0 ELSE coalesce(ms.sim, 0) END) AS done
      FROM enrollments e JOIN ym ON ym.id = e.module_id
      LEFT JOIN ms ON ms.mid = e.module_id
      LEFT JOIN att ON att.sid = e.student_id AND att.mid = e.module_id
      GROUP BY e.student_id
    )
    SELECT u.id, u.first_name AS firstName, u.last_name AS lastName, u.email,
           coalesce(ch.class_name, u.class_name) AS className,
           coalesce(en.modules, 0) AS modules, coalesce(en.planned, 0) AS plannedMinutes,
           coalesce(en.held, 0) AS heldMinutes, coalesce(en.done, 0) AS completedMinutes
    FROM users u
    LEFT JOIN class_history ch ON ch.student_id = u.id AND ch.school_year_id = ${year.id}
    LEFT JOIN en ON en.sid = u.id
    WHERE u.role = 'STUDENT' AND u.active = 1
    ORDER BY u.class_name, u.last_name, u.first_name`);
  });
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
  // Ohne Einschränkung die Termine in zeitlicher Reihenfolge lesen (Index sessions_starts_idx) und nach
  // `limit` Treffern aufhören, statt alle Termine des Jahres zu lesen und zu sortieren.
  const join = sql.raw(opts.teacherId || opts.studentId ? "JOIN" : "CROSS JOIN");
  return (await getDb()).all<UpcomingSessionRow>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.icon, k.icon AS categoryIcon, k.color, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
    FROM sessions s ${join} modules m ON m.id = s.module_id LEFT JOIN categories k ON k.key = m.category
    WHERE m.school_year_id = ${yearId} AND s.starts_at >= ${await getNow()} ${extra}
    ORDER BY s.starts_at LIMIT ${limit}`);
}

/** Vergangene Termine eigener Module, bei denen noch nicht für alle Teilnehmer Anwesenheit erfasst ist. */
export async function openAttendanceChecks(yearId: string, teacherId?: string) {
  const extra = teacherId ? sql`AND ${teaches(teacherId)}` : sql``;
  const visible = await attendanceVisible();
  const sim = await simulatedSessionSql();
  return (await getDb()).all<{ id: string; moduleId: string; title: string; startsAt: number; enrolled: number; recorded: number } & ModuleIconCols>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.icon, k.icon AS categoryIcon, k.color, s.starts_at AS startsAt,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible}) AS recorded
    FROM sessions s JOIN modules m ON m.id = s.module_id LEFT JOIN categories k ON k.key = m.category
    WHERE m.school_year_id = ${yearId} AND s.starts_at <= ${await getNow()} ${extra} AND NOT ${sim}
      AND (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) > (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible})
    ORDER BY s.starts_at DESC LIMIT 50`);
}

/** Aktive Lehrpersonen mit Kürzel, aber ohne Vornamen (aus der Lehrerliste der Schule übernommen). */
export async function teachersWithoutFirstName() {
  return (await getDb()).all<{ id: string; lastName: string; shortCode: string }>(sql`
    SELECT id, last_name AS lastName, short_code AS shortCode FROM users
    WHERE role <> 'STUDENT' AND active = 1 AND short_code IS NOT NULL AND trim(first_name) = ''
    ORDER BY last_name, short_code`);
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
  // Eigene Termine (wenige) aus der Datenbank, alle Termine des Jahres aus dem Zwischenspeicher:
  // Ein Vergleich in der Datenbank würde für jeden eigenen Termin alle Termine des Jahres lesen.
  const [own, year] = await Promise.all([
    (await getDb()).all<{ moduleId: string; title: string; startsAt: number; durationMinutes: number }>(sql`
      SELECT s.module_id AS moduleId, m.title, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
      FROM enrollments e JOIN modules m ON m.id = e.module_id JOIN sessions s ON s.module_id = e.module_id
      WHERE e.student_id = ${studentId} AND s.starts_at >= ${now - 86400000}`),
    yearSessions(yearId),
  ]);
  const clashes = new Map<string, Clash>();
  for (const o of own) {
    const end = o.startsAt + o.durationMinutes * 60000;
    // Termine, die vor dem Ende von `o` beginnen und nach dem Beginn von `o` enden
    for (let i = firstStartingAtOrAfter(year.list, o.startsAt - year.maxMs); i < year.list.length && year.list[i]!.startsAt < end; i++) {
      const s = year.list[i]!;
      if (s.moduleId === o.moduleId || s.startsAt < now || s.endsAt <= o.startsAt) continue;
      const hit = clashes.get(s.moduleId);
      if (!hit || s.startsAt < hit.startsAt) clashes.set(s.moduleId, { moduleId: s.moduleId, otherTitle: o.title, startsAt: s.startsAt });
    }
  }
  return clashes;
}

type YearSession = { moduleId: string; startsAt: number; endsAt: number };

/** Alle Termine eines Schuljahres nach Beginn sortiert (zwischengespeichert), maxMs = längste Dauer. */
function yearSessions(yearId: string): Promise<{ list: YearSession[]; maxMs: number }> {
  return memo("yearSessions", [yearId], async () => {
    const rows = await (await getDb()).all<{ moduleId: string; startsAt: number; durationMinutes: number }>(sql`
      SELECT s.module_id AS moduleId, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
      FROM sessions s JOIN modules m ON m.id = s.module_id
      WHERE m.school_year_id = ${yearId} ORDER BY s.starts_at`);
    const list = rows.map((r) => ({ moduleId: r.moduleId, startsAt: r.startsAt, endsAt: r.startsAt + r.durationMinutes * 60000 }));
    return { list, maxMs: list.reduce((max, s) => Math.max(max, s.endsAt - s.startsAt), 0) };
  });
}

/** Index des ersten Termins, der zu `t` oder später beginnt (binäre Suche). */
function firstStartingAtOrAfter(list: YearSession[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.startsAt < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export type LiveSession = { id: string; moduleId: string; title: string; location: string; startsAt: number; durationMinutes: number };

/** Termine eigener Module, die gerade laufen (ab 15 Minuten vor Beginn bis zum Ende). */
export async function liveSessions(teacherId: string, at?: number): Promise<LiveSession[]> {
  const now = at ?? (await getNow());
  return (await getDb()).all<LiveSession>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes
    FROM sessions s CROSS JOIN modules m ON m.id = s.module_id
    WHERE ${teaches(teacherId)}
      AND s.starts_at BETWEEN ${now - 86400000} AND ${now + LIVE_LEAD_MINUTES * 60000}
      AND s.starts_at + s.duration_minutes * 60000 >= ${now}
    ORDER BY s.starts_at`);
}

// Anmeldelimit ────────────────────────────────────────────────────────────────

/** Zeitraum (erster bis letzter Termintag) jedes Moduls des Schuljahres mit Terminen. */
export async function moduleSpans(yearId: string): Promise<Map<string, ModuleSpan>> {
  return memo("moduleSpans", [yearId], async () => {
    const spans = new Map<string, { first: number; last: number }>();
    for (const s of (await yearSessions(yearId)).list) {
      const span = spans.get(s.moduleId);
      if (!span) spans.set(s.moduleId, { first: s.startsAt, last: s.startsAt });
      else span.last = s.startsAt; // Liste ist nach Beginn sortiert
    }
    return new Map(
      [...spans].map(([id, r]) => [id, { firstDay: utcToZoned(new Date(r.first)).day, lastDay: utcToZoned(new Date(r.last)).day }]),
    );
  });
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

/**
 * Anwesenheit eines Termins je Schüler (true = anwesend). Echt erfasste Anwesenheit, mit
 * verstellter Demo-Uhr zusätzlich die simulierte (siehe simulationWindow in clock.ts).
 */
export async function sessionAttendance(termin: { id: string; moduleId: string; startsAt: number | Date; durationMinutes: number }): Promise<Map<string, boolean>> {
  const session = { ...termin, startsAt: Number(termin.startsAt) };
  if (session.startsAt > (await getNow())) return new Map(); // Demo-Uhr vor dem Termin
  const db = await getDb();
  const rows = await db
    .select({ studentId: schema.attendances.studentId, present: schema.attendances.present })
    .from(schema.attendances)
    .where(and(eq(schema.attendances.sessionId, session.id), eq(schema.attendances.simulated, false)));
  if (!(await isSimulatedSession(session, rows.length > 0))) return new Map(rows.map((r) => [r.studentId, r.present]));
  const enrolled = await db.select({ id: schema.enrollments.studentId }).from(schema.enrollments).where(eq(schema.enrollments.moduleId, session.moduleId));
  return new Map(enrolled.map((e) => [e.id, !simulatedAbsent(e.id, session.moduleId)]));
}

/** Eigene Anwesenheit eines Schülers je Termin eines Moduls (Termin-ID → anwesend), inklusive simulierter. */
export async function studentModuleAttendance(moduleId: string, studentId: string): Promise<Map<string, boolean>> {
  const sim = await simulatedSessionSql();
  const rows = await (await getDb()).all<{ sessionId: string; present: number }>(sql`
    SELECT s.id AS sessionId, CASE WHEN ${sim} THEN NOT ${simulatedAbsentSql("e.student_id", "e.module_id")} ELSE a.present END AS present
    FROM sessions s
    JOIN enrollments e ON e.module_id = s.module_id AND e.student_id = ${studentId}
    LEFT JOIN attendances a ON a.session_id = s.id AND a.student_id = e.student_id AND ${await attendanceVisible()}
    WHERE s.module_id = ${moduleId} AND (a.student_id IS NOT NULL OR ${sim})`);
  return new Map(rows.map((r) => [r.sessionId, Boolean(r.present)]));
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
  const rows = await memo(
    "missingAttendance",
    [yearId],
    async () => {
      const visible = await attendanceVisible();
      const sim = await simulatedSessionSql();
      // Anmeldungen je Modul nur einmal zählen statt einmal pro Termin.
      return (await getDb()).all<{ moduleId: string; title: string; teacherName: string; sessionId: string; startsAt: number }>(sql`
    WITH ec AS (
      SELECT e.module_id AS mid, count(*) AS n FROM enrollments e
      WHERE e.module_id IN (SELECT id FROM modules WHERE school_year_id = ${yearId}) GROUP BY e.module_id
    )
    SELECT m.id AS moduleId, m.title, ${nameSql("u")} AS teacherName, s.id AS sessionId, s.starts_at AS startsAt
    FROM ec JOIN modules m ON m.id = ec.mid JOIN sessions s ON s.module_id = m.id JOIN users u ON u.id = m.teacher_id
    WHERE s.starts_at + s.duration_minutes * 60000 <= ${await getNow()} AND NOT ${sim}
      AND ec.n > (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${visible})
    ORDER BY s.starts_at`);
    },
    { timed: true },
  );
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
  const sim = await simulatedSessionSql();
  return (await getDb()).all<TodaySession>(sql`
    SELECT s.id, m.id AS moduleId, m.title, m.location, s.starts_at AS startsAt, s.duration_minutes AS durationMinutes,
           ${nameSql("u")} || coalesce(', ' || ${CO_NAMES}, '') AS teacherName,
           (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id) AS enrolled,
           CASE WHEN ${sim} THEN (SELECT count(*) FROM enrollments e WHERE e.module_id = m.id)
                ELSE (SELECT count(*) FROM attendances a WHERE a.session_id = s.id AND ${await attendanceVisible()}) END AS recorded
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
