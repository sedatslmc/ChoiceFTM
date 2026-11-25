import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { attendanceQuota, countStatuses } from "@/lib/attendance-rules";
import { certificateSerial, suggestCompletion, type CompletionStatus } from "@/lib/completion-rules";

/** Abschlussliste eines Moduls: Quote, Vorschlag aus der Anwesenheit und gespeicherter Status je Schüler. */
export async function moduleCompletionRows(moduleId: string, minAttendance: number) {
  const db = getDb();
  const { users: u, studentProfiles: p, enrollments: e, attendances: a, moduleSessions: s, moduleCompletions: c, certificates: cert } = schema;
  const [[total], students, records, saved, certs] = await Promise.all([
    db.select({ n: sql<number>`count(*)` }).from(s).where(and(eq(s.moduleId, moduleId), eq(s.cancelled, false))),
    db
      .select({ id: u.id, firstName: u.firstName, lastName: u.lastName, className: p.className })
      .from(u)
      .leftJoin(p, eq(p.userId, u.id))
      .where(
        sql`${u.id} in (select ${e.studentId} from ${e} where ${e.moduleId} = ${moduleId} and ${e.status} = 'ASSIGNED'
            union select ${a.studentId} from ${a} where ${a.moduleId} = ${moduleId}
            union select ${c.studentId} from ${c} where ${c.moduleId} = ${moduleId})`,
      )
      .orderBy(asc(u.lastName), asc(u.firstName)),
    db
      .select({ studentId: a.studentId, status: a.status })
      .from(a)
      .innerJoin(s, eq(s.id, a.sessionId))
      .where(and(eq(a.moduleId, moduleId), eq(s.cancelled, false))),
    db.select().from(c).where(eq(c.moduleId, moduleId)),
    db.select({ id: cert.id, studentId: cert.studentId, serial: cert.serial }).from(cert).where(eq(cert.moduleId, moduleId)),
  ]);
  const sessionsTotal = Number(total?.n ?? 0);
  return students.map((st) => {
    const mine = records.filter((r) => r.studentId === st.id).map((r) => r.status);
    const counts = countStatuses(mine);
    const quota = attendanceQuota(counts);
    const completion = saved.find((x) => x.studentId === st.id);
    return {
      ...st,
      counts,
      quota,
      sessionsTotal,
      sessionsRecorded: mine.length,
      suggestion: suggestCompletion({ quota, minAttendance, sessionsTotal, sessionsRecorded: mine.length }),
      status: (completion?.status ?? "OPEN") as CompletionStatus,
      confirmed: Boolean(completion?.confirmedAt),
      note: completion?.note ?? null,
      certificate: certs.find((x) => x.studentId === st.id) ?? null,
    };
  });
}

function newSerial(year: number) {
  return certificateSerial(year, crypto.getRandomValues(new Uint8Array(6)));
}

/**
 * Abschlüsse speichern (bestätigt durch die handelnde Person). Für „Erfolgreich“
 * wird ein Zertifikat ausgestellt, bei einer Rücknahme wird es wieder entfernt.
 */
export async function saveCompletions(moduleId: string, actorId: string, entries: { studentId: string; status: CompletionStatus }[]) {
  if (entries.length === 0) return;
  const db = getDb();
  const { moduleCompletions: c, certificates: cert } = schema;
  const now = new Date();
  const year = now.getFullYear();
  const statements = entries.flatMap((x) => {
    const upsert = db
      .insert(c)
      .values({ studentId: x.studentId, moduleId, status: x.status, confirmedById: actorId, confirmedAt: now, completedAt: x.status === "OPEN" ? null : now })
      .onConflictDoUpdate({
        target: [c.studentId, c.moduleId],
        set: { status: x.status, confirmedById: actorId, confirmedAt: now, completedAt: x.status === "OPEN" ? null : now, updatedAt: now },
      });
    const certificate =
      x.status === "PASSED"
        ? db.insert(cert).values({ serial: newSerial(year), studentId: x.studentId, moduleId }).onConflictDoNothing()
        : db.delete(cert).where(and(eq(cert.studentId, x.studentId), eq(cert.moduleId, moduleId)));
    return [upsert, certificate];
  });
  await db.batch(statements as unknown as [(typeof statements)[number], ...(typeof statements)[number][]]);
}

/** Zertifikat mit allen Angaben für das PDF. */
export async function getCertificate(id: string) {
  const db = getDb();
  const cert = await db.query.certificates.findFirst({
    where: eq(schema.certificates.id, id),
    with: {
      student: { columns: { id: true, firstName: true, lastName: true } },
      module: {
        with: {
          provider: true,
          schoolYear: true,
          supervisors: { with: { user: { columns: { id: true, firstName: true, lastName: true } } } },
        },
      },
    },
  });
  if (!cert) return null;
  const completion = await db.query.moduleCompletions.findFirst({
    where: and(eq(schema.moduleCompletions.studentId, cert.studentId), eq(schema.moduleCompletions.moduleId, cert.moduleId)),
  });
  if (completion?.status !== "PASSED") return null;
  const [credited] = await db
    .select({ minutes: sql<number>`coalesce(sum(${schema.attendances.creditedMinutes}), 0)` })
    .from(schema.attendances)
    .where(and(eq(schema.attendances.studentId, cert.studentId), eq(schema.attendances.moduleId, cert.moduleId)));
  return { ...cert, creditedMinutes: Number(credited?.minutes ?? 0) };
}

/** Erfolgreich absolvierte Module (mit Zertifikat), gefiltert. */
export async function listPassed(filter: { schoolYearId: string; className?: string; moduleId?: string; studentId?: string; q?: string }) {
  const db = getDb();
  const { moduleCompletions: c, users: u, studentProfiles: p, modules: m, certificates: cert } = schema;
  const pattern = filter.q ? `%${filter.q.replace(/[%_]/g, "")}%` : undefined;
  return db
    .select({
      studentId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      className: p.className,
      moduleId: m.id,
      moduleNumber: m.number,
      title: m.title,
      totalMinutes: m.totalMinutes,
      completedAt: c.completedAt,
      certificateId: cert.id,
      serial: cert.serial,
      issuedAt: cert.issuedAt,
    })
    .from(c)
    .innerJoin(u, eq(u.id, c.studentId))
    .leftJoin(p, eq(p.userId, u.id))
    .innerJoin(m, eq(m.id, c.moduleId))
    .leftJoin(cert, and(eq(cert.studentId, c.studentId), eq(cert.moduleId, c.moduleId)))
    .where(
      and(
        eq(c.status, "PASSED"),
        eq(m.schoolYearId, filter.schoolYearId),
        filter.className ? eq(p.className, filter.className) : undefined,
        filter.moduleId ? eq(m.id, filter.moduleId) : undefined,
        filter.studentId ? eq(u.id, filter.studentId) : undefined,
        pattern ? sql`(${u.firstName} like ${pattern} or ${u.lastName} like ${pattern} or ${u.firstName} || ' ' || ${u.lastName} like ${pattern})` : undefined,
      ),
    )
    .orderBy(asc(p.className), asc(u.lastName), asc(u.firstName), asc(m.title));
}

/** Alle Abschlüsse eines Schülers (für „Teilnahme & Zertifikate“). */
export async function studentCompletions(studentId: string, schoolYearIds: string[]) {
  if (schoolYearIds.length === 0) return [];
  const db = getDb();
  const { moduleCompletions: c, modules: m, certificates: cert, schoolYears: y } = schema;
  return db
    .select({
      moduleId: m.id,
      title: m.title,
      kind: m.kind,
      yearName: y.name,
      status: c.status,
      completedAt: c.completedAt,
      certificateId: cert.id,
      serial: cert.serial,
    })
    .from(c)
    .innerJoin(m, eq(m.id, c.moduleId))
    .innerJoin(y, eq(y.id, m.schoolYearId))
    .leftJoin(cert, and(eq(cert.studentId, c.studentId), eq(cert.moduleId, c.moduleId)))
    .where(and(eq(c.studentId, studentId), inArray(m.schoolYearId, schoolYearIds)))
    .orderBy(asc(y.startDate), asc(m.title));
}
