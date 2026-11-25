import "server-only";

import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { canManageModule } from "@/lib/auth/permissions";
import type { SessionUser } from "@/lib/auth/session";

/** Lädt ein Modul samt Betreuern, wenn `actor` es verwalten darf; sonst null. */
export async function getManageableModule(moduleId: string, actor: SessionUser) {
  const db = getDb();
  const mod = await db.query.modules.findFirst({
    where: eq(schema.modules.id, moduleId),
    with: {
      supervisors: { with: { user: { columns: { id: true, firstName: true, lastName: true, email: true } } } },
      category: true,
      provider: true,
      schoolYear: true,
    },
  });
  if (!mod) return null;
  if (!canManageModule(actor, mod.supervisors.map((s) => s.userId))) return null;
  return mod;
}

/** Lehrpersonen und Betreuer, die einem Modul zugeordnet werden können. */
export async function listSupervisorCandidates() {
  const u = schema.users;
  return getDb()
    .select({
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      isExternal: schema.staffProfiles.isExternal,
      providerName: schema.providers.name,
    })
    .from(u)
    .leftJoin(schema.staffProfiles, eq(schema.staffProfiles.userId, u.id))
    .leftJoin(schema.providers, eq(schema.providers.id, schema.staffProfiles.providerId))
    .where(and(eq(u.role, "TEACHER"), ne(u.status, "INACTIVE")))
    .orderBy(asc(u.lastName), asc(u.firstName));
}

/** Prüft, dass alle IDs aktive Lehrpersonen/Betreuer sind. */
export async function validSupervisorIds(ids: string[]): Promise<boolean> {
  if (ids.length === 0) return false;
  const u = schema.users;
  const rows = await getDb()
    .select({ id: u.id })
    .from(u)
    .where(and(inArray(u.id, ids), eq(u.role, "TEACHER"), ne(u.status, "INACTIVE")));
  return rows.length === new Set(ids).size;
}

export async function nextModuleNumber(): Promise<number> {
  const [row] = await getDb()
    .select({ max: sql<number | null>`max(${schema.modules.number})` })
    .from(schema.modules);
  return (row?.max ?? 0) + 1;
}

/** SQL-Anweisung: Gesamtumfang aus den nicht abgesagten Terminen neu berechnen. */
export function recomputeTotalStatement(moduleId: string) {
  const s = schema.moduleSessions;
  return getDb()
    .update(schema.modules)
    .set({
      totalMinutes: sql`(select coalesce(sum(${s.durationMinutes}), 0) from ${s} where ${s.moduleId} = ${moduleId} and ${s.cancelled} = 0)`,
    })
    .where(eq(schema.modules.id, moduleId));
}

export async function hasAttendance(moduleId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: schema.attendances.id })
    .from(schema.attendances)
    .where(eq(schema.attendances.moduleId, moduleId))
    .limit(1);
  return Boolean(row);
}

/** Auswahllisten für das Modulformular. */
export async function loadModuleFormOptions() {
  const db = getDb();
  const [schoolYears, categories, providers, candidates] = await Promise.all([
    db
      .select({ id: schema.schoolYears.id, name: schema.schoolYears.name, status: schema.schoolYears.status })
      .from(schema.schoolYears)
      .where(ne(schema.schoolYears.status, "ARCHIVED"))
      .orderBy(sql`${schema.schoolYears.startDate} desc`),
    db.select({ id: schema.moduleCategories.id, name: schema.moduleCategories.name }).from(schema.moduleCategories).orderBy(asc(schema.moduleCategories.name)),
    db.select({ id: schema.providers.id, name: schema.providers.name }).from(schema.providers).orderBy(asc(schema.providers.name)),
    listSupervisorCandidates(),
  ]);
  return { schoolYears, categories, providers, candidates };
}

/** Formular-Vorbelegung aus einem gespeicherten Modul. */
export function moduleToFormDefaults(mod: NonNullable<Awaited<ReturnType<typeof getManageableModule>>>) {
  const comma = (n: number) => String(n).replace(".", ",");
  return {
    schoolYearId: mod.schoolYearId,
    title: mod.title,
    description: mod.description,
    categoryId: mod.categoryId,
    providerId: mod.providerId,
    kind: mod.kind,
    block: mod.block,
    scheduleType: mod.scheduleType,
    startDate: mod.startDate,
    endDate: mod.endDate,
    startTime: mod.defaultStartTime,
    sessionHours: comma(Math.round((mod.minutesPerSession / 60) * 100) / 100),
    location: mod.location,
    minParticipants: mod.minParticipants,
    maxParticipants: mod.maxParticipants,
    minParticipantsException: mod.minParticipantsException,
    contact: mod.contact,
    cost: mod.costCents == null ? "" : (mod.costCents / 100).toFixed(2).replace(".", ","),
    successMinAttendance: mod.successMinAttendance,
    status: mod.status,
    supervisorIds: mod.supervisors.map((s) => s.userId),
    leadSupervisorId: mod.supervisors.find((s) => s.isLead)?.userId ?? mod.supervisors[0]?.userId,
  };
}
