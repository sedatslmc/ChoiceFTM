import "server-only";

import { and, asc, eq, inArray, like, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { col } from "@/db/sql";
import { allocateByArrival, phaseState } from "@/lib/registration-rules";

/** Status, die einen Platz belegen bzw. als aktive Anmeldung gelten. */
export const ACTIVE_STATUSES = ["REGISTERED", "ASSIGNED", "WAITLISTED"] as const;

/** Alle Anmeldephasen eines Schuljahres mit berechnetem Zustand. */
export async function listPhases(schoolYearId: string) {
  const phases = await getDb()
    .select()
    .from(schema.registrationPhases)
    .where(eq(schema.registrationPhases.schoolYearId, schoolYearId))
    .orderBy(asc(schema.registrationPhases.opensAt));
  const now = Date.now();
  return phases.map((p) => ({ ...p, state: phaseState(p, now) }));
}

/** Die gerade offene Anmeldephase des Schuljahres, falls vorhanden. */
export async function getOpenPhase(schoolYearId: string) {
  return (await listPhases(schoolYearId)).find((p) => p.state === "OPEN") ?? null;
}

/** Belegung je Modul: zugeordnet, angemeldet (wartet auf Zuteilung), Warteliste. */
export async function seatCounts(moduleIds: string[]) {
  if (moduleIds.length === 0) return new Map<string, { assigned: number; registered: number; waitlisted: number }>();
  const e = schema.enrollments;
  const rows = await getDb()
    .select({ moduleId: e.moduleId, status: e.status, n: sql<number>`count(*)` })
    .from(e)
    .where(and(inArray(e.moduleId, moduleIds), inArray(e.status, [...ACTIVE_STATUSES])))
    .groupBy(e.moduleId, e.status);
  const map = new Map(moduleIds.map((id) => [id, { assigned: 0, registered: 0, waitlisted: 0 }]));
  for (const r of rows) {
    const entry = map.get(r.moduleId)!;
    if (r.status === "ASSIGNED") entry.assigned = Number(r.n);
    if (r.status === "REGISTERED") entry.registered = Number(r.n);
    if (r.status === "WAITLISTED") entry.waitlisted = Number(r.n);
  }
  return map;
}

/**
 * Prüft, ob sich Termine des Moduls mit Terminen anderer Module überschneiden,
 * für die der Schüler aktiv angemeldet ist. Gibt den Titel des ersten Konflikts zurück.
 */
export async function findTimeConflict(studentId: string, moduleId: string): Promise<string | null> {
  const s1 = schema.moduleSessions;
  const [row] = await getDb()
    .select({ title: schema.modules.title })
    .from(schema.enrollments)
    .innerJoin(schema.modules, eq(schema.modules.id, schema.enrollments.moduleId))
    .where(
      and(
        eq(schema.enrollments.studentId, studentId),
        ne(schema.enrollments.moduleId, moduleId),
        inArray(schema.enrollments.status, [...ACTIVE_STATUSES]),
        sql`exists (
          select 1 from ${s1} a join ${s1} b on a.starts_at < b.ends_at and b.starts_at < a.ends_at
          where a.module_id = ${moduleId} and b.module_id = ${schema.enrollments.moduleId}
            and a.cancelled = 0 and b.cancelled = 0
        )`,
      ),
    )
    .limit(1);
  return row?.title ?? null;
}

/**
 * Vergibt freie Plätze eines Moduls an offene Anmeldungen bzw. die Warteliste.
 * `includeRegistered`: auch noch nicht zugeteilte Anmeldungen (Admin-Modus) verteilen.
 * Gibt die Anzahl neu zugeordneter Schüler zurück.
 */
export async function fillSeats(moduleId: string, actorId: string | null, includeRegistered: boolean): Promise<{ assigned: number; waitlisted: number; rejected: number }> {
  const db = getDb();
  const e = schema.enrollments;
  const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId), with: { schoolYear: true } });
  if (!mod) return { assigned: 0, waitlisted: 0, rejected: 0 };
  const counts = (await seatCounts([moduleId])).get(moduleId)!;
  let free = mod.maxParticipants - counts.assigned;

  // 1. Warteliste in Reihenfolge nachrücken lassen
  const waiting = await db
    .select({ id: e.id })
    .from(e)
    .where(and(eq(e.moduleId, moduleId), eq(e.status, "WAITLISTED")))
    .orderBy(asc(e.waitlistPosition), asc(e.registeredAt));
  const promote = free > 0 ? waiting.slice(0, free) : [];
  free -= promote.length;

  // 2. Offene Anmeldungen (Admin-Modus) nach Anmeldezeit verteilen
  let plan = { assign: [] as { id: string; registeredAt: Date }[], waitlist: [] as { id: string; registeredAt: Date }[], reject: [] as { id: string; registeredAt: Date }[] };
  if (includeRegistered) {
    const pending = await db.select({ id: e.id, registeredAt: e.registeredAt }).from(e).where(and(eq(e.moduleId, moduleId), eq(e.status, "REGISTERED")));
    plan = allocateByArrival(pending, free, mod.schoolYear.waitlistEnabled);
  }

  const toAssign = [...promote.map((p) => p.id), ...plan.assign.map((p) => p.id)];
  const statements = [];
  if (toAssign.length) statements.push(db.update(e).set({ status: "ASSIGNED", waitlistPosition: null, changedById: actorId }).where(inArray(e.id, toAssign)));
  plan.waitlist.forEach((p) =>
    statements.push(
      db
        .update(e)
        .set({ status: "WAITLISTED", waitlistPosition: sql`(select coalesce(max(${e.waitlistPosition}), 0) from ${e} where ${e.moduleId} = ${moduleId}) + 1`, changedById: actorId })
        .where(eq(e.id, p.id)),
    ),
  );
  if (plan.reject.length) statements.push(db.update(e).set({ status: "NOT_ASSIGNED", changedById: actorId }).where(inArray(e.id, plan.reject.map((p) => p.id))));
  if (statements.length) await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
  return { assigned: toAssign.length, waitlisted: plan.waitlist.length, rejected: plan.reject.length };
}

/** Geplante Minuten aus zugeordneten Modulen pro Schüler (für die Liste „nicht ausreichend zugeteilt“). */
export function countsToTargetSql(supportCounts: boolean) {
  return supportCounts ? sql`1 = 1` : sql`${schema.modules.kind} <> 'SUPPORT'`;
}

/**
 * Schüler, deren zugeordnete Module das Stundenziel des Schuljahres nicht
 * abdecken (Förderstunde nur, wenn sie zum Ziel zählt).
 */
export async function listUnderAssigned(
  year: { id: string; defaultTargetHours: number; supportCountsToTarget: boolean },
  filter: { className?: string; q?: string } = {},
) {
  const db = getDb();
  const { users: u, studentProfiles: p, enrollments: e, modules: m, studentHourTargets: t } = schema;
  const q = filter.q?.trim() ?? "";
  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const kindFilter = year.supportCountsToTarget ? sql`1 = 1` : sql`${m.kind} <> 'SUPPORT'`;
  const target = sql<number>`coalesce((select ${t.targetHours} from ${t} where ${t.studentId} = ${col(u.id)} and ${t.schoolYearId} = ${year.id}), ${year.defaultTargetHours}) * 60`;
  const assigned = sql<number>`coalesce((select sum(${m.totalMinutes}) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} = 'ASSIGNED' and ${kindFilter}), 0)`;
  const pendingCount = sql<number>`(select count(*) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} in ('REGISTERED', 'WAITLISTED'))`;
  const rejectedCount = sql<number>`(select count(*) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} = 'NOT_ASSIGNED')`;
  return db
    .select({ id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, className: p.className, target, assigned, pending: pendingCount, rejected: rejectedCount })
    .from(u)
    .leftJoin(p, eq(p.userId, u.id))
    .where(
      and(
        eq(u.role, "STUDENT"),
        eq(u.status, "ACTIVE"),
        filter.className ? eq(p.className, filter.className) : undefined,
        q ? or(like(u.firstName, pattern), like(u.lastName, pattern), like(sql`${u.firstName} || ' ' || ${u.lastName}`, pattern)) : undefined,
        sql`${assigned} < ${target}`,
      ),
    )
    .orderBy(asc(p.className), asc(u.lastName), asc(u.firstName))
    .limit(2000);
}
