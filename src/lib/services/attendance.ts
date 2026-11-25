import "server-only";

import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { attendanceQuota, countStatuses, trafficLight, type AttendanceCounts, type TrafficLight } from "@/lib/attendance-rules";
import { getManageableModule } from "./modules";

type Limits = { attendanceGreenMin: number; attendanceYellowMin: number; attendanceMinSessions: number };
export const lightFor = (c: AttendanceCounts, y: Limits): TrafficLight =>
  trafficLight(c, { greenMin: y.attendanceGreenMin, yellowMin: y.attendanceYellowMin, minSessions: y.attendanceMinSessions });

/** Termin samt Modul, wenn `actor` die Anwesenheit erfassen darf; sonst null. */
export async function getRecordableSession(sessionId: string, actor: SessionUser) {
  const session = await getDb().query.moduleSessions.findFirst({ where: eq(schema.moduleSessions.id, sessionId) });
  if (!session) return null;
  const mod = await getManageableModule(session.moduleId, actor);
  return mod ? { session, mod } : null;
}

/** Teilnehmerliste eines Termins: zugeordnete Schüler plus alle, für die schon etwas erfasst ist. */
export async function sessionRoster(sessionId: string, moduleId: string) {
  const db = getDb();
  const { users: u, studentProfiles: p, enrollments: e, attendances: a } = schema;
  return db
    .select({
      studentId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      className: p.className,
      status: a.status,
      enrolled: sql<number>`exists (select 1 from ${e} where ${e.studentId} = ${col(u.id)} and ${e.moduleId} = ${moduleId} and ${e.status} = 'ASSIGNED')`,
    })
    .from(u)
    .leftJoin(p, eq(p.userId, u.id))
    .leftJoin(a, and(eq(a.studentId, u.id), eq(a.sessionId, sessionId)))
    .where(
      sql`${u.id} in (select ${e.studentId} from ${e} where ${e.moduleId} = ${moduleId} and ${e.status} = 'ASSIGNED'
          union select ${a.studentId} from ${a} where ${a.sessionId} = ${sessionId})`,
    )
    .orderBy(asc(u.lastName), asc(u.firstName));
}

/** Anwesenheitsmatrix eines Moduls: Termine bis heute × Teilnehmer, mit Quote und Ampel je Schüler. */
export async function moduleAttendance(moduleId: string, limits: Limits) {
  const db = getDb();
  const { users: u, studentProfiles: p, enrollments: e, attendances: a, moduleSessions: s } = schema;
  const [sessions, students, records] = await Promise.all([
    db
      .select({ id: s.id, startsAt: s.startsAt, durationMinutes: s.durationMinutes })
      .from(s)
      .where(and(eq(s.moduleId, moduleId), eq(s.cancelled, false), lte(s.startsAt, new Date())))
      .orderBy(asc(s.startsAt)),
    db
      .select({ id: u.id, firstName: u.firstName, lastName: u.lastName, className: p.className })
      .from(u)
      .leftJoin(p, eq(p.userId, u.id))
      .where(
        sql`${u.id} in (select ${e.studentId} from ${e} where ${e.moduleId} = ${moduleId} and ${e.status} = 'ASSIGNED'
            union select ${a.studentId} from ${a} where ${a.moduleId} = ${moduleId})`,
      )
      .orderBy(asc(u.lastName), asc(u.firstName)),
    db.select({ studentId: a.studentId, sessionId: a.sessionId, status: a.status, creditedMinutes: a.creditedMinutes }).from(a).where(eq(a.moduleId, moduleId)),
  ]);
  const byKey = new Map(records.map((r) => [`${r.studentId}:${r.sessionId}`, r]));
  const rows = students.map((st) => {
    const mine = records.filter((r) => r.studentId === st.id);
    const counts = countStatuses(mine.map((r) => r.status));
    return {
      ...st,
      counts,
      quota: attendanceQuota(counts),
      light: lightFor(counts, limits),
      creditedMinutes: mine.reduce((sum, r) => sum + r.creditedMinutes, 0),
      statusFor: (sessionId: string) => byKey.get(`${st.id}:${sessionId}`)?.status ?? null,
    };
  });
  const recordedSessions = new Set(records.map((r) => r.sessionId));
  const all = countStatuses(records.map((r) => r.status));
  return {
    sessions: sessions.map((x) => ({ ...x, recorded: recordedSessions.has(x.id) })),
    rows,
    moduleQuota: attendanceQuota(all),
    moduleLight: lightFor(all, { ...limits, attendanceMinSessions: limits.attendanceMinSessions }),
  };
}

/**
 * Vergangene, nicht abgesagte Termine, für die noch nicht alle zugeordneten
 * Teilnehmer erfasst sind ("offene Anwesenheitslisten").
 */
export async function openAttendanceSessions(actor: SessionUser, limit = 50) {
  const db = getDb();
  const { moduleSessions: s, modules: m, enrollments: e, attendances: a, moduleSupervisors: ms, schoolYears: y } = schema;
  const assignedCount = sql<number>`(select count(*) from ${e} where ${e.moduleId} = ${col(m.id)} and ${e.status} = 'ASSIGNED')`;
  const recordedCount = sql<number>`(select count(*) from ${a} where ${a.sessionId} = ${col(s.id)})`;
  return db
    .select({ id: s.id, startsAt: s.startsAt, durationMinutes: s.durationMinutes, moduleId: m.id, title: m.title, assigned: assignedCount, recorded: recordedCount })
    .from(s)
    .innerJoin(m, eq(m.id, s.moduleId))
    .innerJoin(y, eq(y.id, m.schoolYearId))
    .where(
      and(
        eq(y.status, "ACTIVE"),
        eq(s.cancelled, false),
        lte(s.startsAt, new Date()),
        sql`${assignedCount} > 0`,
        sql`${recordedCount} < ${assignedCount}`,
        actor.role === "ADMIN" ? undefined : inArray(m.id, db.select({ id: ms.moduleId }).from(ms).where(eq(ms.userId, actor.id))),
      ),
    )
    .orderBy(asc(s.startsAt))
    .limit(limit);
}

/** Stunden und Teilnahme eines Schülers je Modul im Schuljahr. */
export async function studentModuleBreakdown(studentId: string, year: Limits & { id: string }) {
  const db = getDb();
  const { modules: m, enrollments: e, attendances: a, moduleSessions: s } = schema;
  const mods = await db
    .select({
      id: m.id,
      title: m.title,
      kind: m.kind,
      totalMinutes: m.totalMinutes,
      successMinAttendance: m.successMinAttendance,
      enrollment: sql<string | null>`(select ${e.status} from ${e} where ${e.moduleId} = ${col(m.id)} and ${e.studentId} = ${studentId})`,
      pastSessions: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0 and ${s.startsAt} <= ${Date.now()})`,
      sessionCount: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0)`,
    })
    .from(m)
    .where(
      and(
        eq(m.schoolYearId, year.id),
        sql`(exists (select 1 from ${e} where ${e.moduleId} = ${m.id} and ${e.studentId} = ${studentId} and ${e.status} = 'ASSIGNED')
          or exists (select 1 from ${a} where ${a.moduleId} = ${m.id} and ${a.studentId} = ${studentId}))`,
      ),
    )
    .orderBy(asc(m.title));
  const records = mods.length
    ? await db
        .select({ moduleId: a.moduleId, sessionId: a.sessionId, status: a.status, creditedMinutes: a.creditedMinutes, startsAt: s.startsAt, durationMinutes: s.durationMinutes })
        .from(a)
        .innerJoin(s, eq(s.id, a.sessionId))
        .where(and(eq(a.studentId, studentId), inArray(a.moduleId, mods.map((x) => x.id))))
        .orderBy(asc(s.startsAt))
    : [];
  return mods.map((mod) => {
    const mine = records.filter((r) => r.moduleId === mod.id);
    const counts = countStatuses(mine.map((r) => r.status));
    return {
      ...mod,
      counts,
      quota: attendanceQuota(counts),
      light: lightFor(counts, year),
      creditedMinutes: mine.reduce((sum, r) => sum + r.creditedMinutes, 0),
      records: mine,
    };
  });
}

export async function listAdjustments(studentId: string, schoolYearId: string) {
  const h = schema.hourAdjustments;
  return getDb().query.hourAdjustments.findMany({
    where: and(eq(h.studentId, studentId), eq(h.schoolYearId, schoolYearId)),
    orderBy: asc(h.createdAt),
    with: { createdBy: { columns: { firstName: true, lastName: true } } },
  });
}
