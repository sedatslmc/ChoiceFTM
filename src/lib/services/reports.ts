import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { col } from "@/db/sql";
import type { SessionUser } from "@/lib/auth/session";
import type { ModuleStatus } from "@/db/schema";
import { attendanceQuota } from "@/lib/attendance-rules";
import { lightFor } from "./attendance";

type Year = { id: string; attendanceGreenMin: number; attendanceYellowMin: number; attendanceMinSessions: number };
export type ReportFilter = { supervisorId?: string; status?: ModuleStatus; categoryId?: string };

/**
 * Auswertung je Modul: Belegung, Kapazität, Termine, Teilnahmequote und Abschlüsse.
 * Lehrpersonen sehen nur ihre eigenen Module.
 */
export async function moduleReport(year: Year, actor: SessionUser, filter: ReportFilter = {}) {
  const db = getDb();
  const { modules: m, moduleSupervisors: ms, enrollments: e, moduleSessions: s, attendances: a, moduleCompletions: c, moduleCategories: cat, users: u } = schema;
  const own = actor.role === "ADMIN" ? undefined : db.select({ id: ms.moduleId }).from(ms).where(eq(ms.userId, actor.id));
  const bySupervisor = filter.supervisorId ? db.select({ id: ms.moduleId }).from(ms).where(eq(ms.userId, filter.supervisorId)) : undefined;
  const count = (table: typeof e | typeof c, status: string) =>
    sql<number>`(select count(*) from ${table} where ${table.moduleId} = ${col(m.id)} and ${table.status} = ${status})`;
  const attendance = (status: string) => sql<number>`(select count(*) from ${a} where ${a.moduleId} = ${col(m.id)} and ${a.status} = ${status})`;

  const rows = await db
    .select({
      id: m.id,
      number: m.number,
      title: m.title,
      kind: m.kind,
      status: m.status,
      block: m.block,
      startDate: m.startDate,
      endDate: m.endDate,
      location: m.location,
      totalMinutes: m.totalMinutes,
      min: m.minParticipants,
      max: m.maxParticipants,
      successMinAttendance: m.successMinAttendance,
      category: cat.name,
      assigned: count(e, "ASSIGNED"),
      registered: count(e, "REGISTERED"),
      waitlisted: count(e, "WAITLISTED"),
      sessions: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0)`,
      pastSessions: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0 and ${s.startsAt} <= ${Date.now()})`,
      recordedSessions: sql<number>`(select count(distinct ${a.sessionId}) from ${a} where ${a.moduleId} = ${col(m.id)})`,
      present: attendance("PRESENT"),
      absent: attendance("ABSENT"),
      excused: attendance("EXCUSED"),
      creditedMinutes: sql<number>`(select coalesce(sum(${a.creditedMinutes}), 0) from ${a} where ${a.moduleId} = ${col(m.id)})`,
      passed: count(c, "PASSED"),
      failed: count(c, "FAILED"),
      supervisors: sql<string | null>`(select group_concat(${u.firstName} || ' ' || ${u.lastName}, ', ') from ${ms} join ${u} on ${u.id} = ${ms.userId} where ${ms.moduleId} = ${col(m.id)})`,
    })
    .from(m)
    .leftJoin(cat, eq(cat.id, m.categoryId))
    .where(
      and(
        eq(m.schoolYearId, year.id),
        own ? inArray(m.id, own) : undefined,
        bySupervisor ? inArray(m.id, bySupervisor) : undefined,
        filter.status ? eq(m.status, filter.status) : undefined,
        filter.categoryId ? eq(m.categoryId, filter.categoryId) : undefined,
      ),
    )
    .orderBy(asc(m.title));

  return rows.map((r) => {
    const counts = { present: Number(r.present), absent: Number(r.absent), excused: Number(r.excused) };
    const assigned = Number(r.assigned);
    return {
      ...r,
      assigned,
      free: Math.max(0, r.max - assigned),
      quota: attendanceQuota(counts),
      light: lightFor(counts, year),
      counts,
    };
  });
}

export type ModuleReportRow = Awaited<ReturnType<typeof moduleReport>>[number];

/** Schulweite Kennzahlen aus der Modulauswertung. */
export function summarize(rows: ModuleReportRow[]) {
  const active = rows.filter((r) => r.status === "OPEN" || r.status === "CLOSED");
  const all = rows.reduce((acc, r) => ({ present: acc.present + r.counts.present, absent: acc.absent + r.counts.absent, excused: acc.excused + r.counts.excused }), { present: 0, absent: 0, excused: 0 });
  return {
    modules: rows.length,
    activeModules: active.length,
    seats: active.reduce((a, r) => a + r.max, 0),
    assigned: active.reduce((a, r) => a + r.assigned, 0),
    free: rows.filter((r) => r.status === "OPEN").reduce((a, r) => a + r.free, 0),
    offeredMinutes: active.reduce((a, r) => a + r.totalMinutes, 0),
    belowMinimum: active.filter((r) => r.assigned < r.min).length,
    quota: attendanceQuota(all),
    passed: rows.reduce((a, r) => a + Number(r.passed), 0),
    creditedMinutes: rows.reduce((a, r) => a + Number(r.creditedMinutes), 0),
  };
}
