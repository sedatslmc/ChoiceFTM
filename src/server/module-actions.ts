"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/permissions";
import { assertPermission, type SessionUser } from "@/lib/auth/session";
import { generateSessions } from "@/lib/services/schedule";
import {
  getManageableModule,
  hasAttendance,
  nextModuleNumber,
  recomputeTotalStatement,
  validSupervisorIds,
} from "@/lib/services/modules";
import { utcToZoned, zonedToUtc } from "@/lib/time";
import { formObject, formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { moduleSchema, sessionSchema, type ModuleInput } from "@/lib/validation/modules";
import { handleAuthError } from "./action-utils";

const NOT_FOUND = "Modul wurde nicht gefunden oder du darfst es nicht bearbeiten.";

function revalidateModule(id?: string) {
  revalidatePath("/module");
  revalidatePath("/termine");
  if (id) revalidatePath(`/module/${id}`);
}

/**
 * Liest und prüft das Modulformular. Lehrpersonen dürfen weder den Status noch
 * Ausnahmen von der Mindestteilnehmerzahl setzen und bleiben selbst Betreuer.
 */
async function parseModuleForm(
  formData: FormData,
  actor: SessionUser,
  existing?: { minParticipantsException: boolean },
): Promise<{ data: ModuleInput } | { state: ActionState }> {
  const raw = formObject(formData);
  const isAdmin = hasPermission(actor.role, "modules.manageAll");
  if (!isAdmin) {
    delete raw.status;
    raw.minParticipantsException = existing?.minParticipantsException ? "on" : undefined;
    const ids = raw.supervisorIds === undefined ? [] : ([] as string[]).concat(raw.supervisorIds as string | string[]);
    if (!ids.includes(actor.id)) raw.supervisorIds = [...ids, actor.id];
  }

  const parsed = moduleSchema.safeParse(raw);
  if (!parsed.success) return { state: { errors: toFieldErrors(parsed.error), values: formValues(formData) } };
  const data = parsed.data;

  if (!(await validSupervisorIds(data.supervisorIds))) {
    return { state: { errors: { supervisorIds: "Bitte nur aktive Lehrpersonen oder Betreuer wählen." }, values: formValues(formData) } };
  }
  const year = await getDb().query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, data.schoolYearId) });
  if (!year || year.status === "ARCHIVED") {
    return { state: { errors: { schoolYearId: "Bitte ein nicht archiviertes Schuljahr wählen." }, values: formValues(formData) } };
  }
  return { data };
}

function moduleValues(data: ModuleInput) {
  return {
    schoolYearId: data.schoolYearId,
    title: data.title,
    description: data.description,
    categoryId: data.categoryId,
    providerId: data.providerId,
    kind: data.kind,
    block: data.block,
    scheduleType: data.scheduleType,
    startDate: data.startDate,
    endDate: data.scheduleType === "ONCE" ? null : data.endDate,
    defaultStartTime: data.startTime,
    minutesPerSession: data.minutesPerSession,
    location: data.location,
    minParticipants: data.minParticipants,
    maxParticipants: data.maxParticipants,
    minParticipantsException: data.minParticipantsException,
    contact: data.contact,
    costCents: data.costCents,
    successMinAttendance: data.successMinAttendance,
  };
}

function supervisorRows(moduleId: string, data: ModuleInput) {
  const lead = data.leadSupervisorId && data.supervisorIds.includes(data.leadSupervisorId) ? data.leadSupervisorId : data.supervisorIds[0];
  return [...new Set(data.supervisorIds)].map((userId) => ({ moduleId, userId, isLead: userId === lead }));
}

function sessionRows(moduleId: string, data: ModuleInput) {
  return generateSessions({
    scheduleType: data.scheduleType,
    startDate: data.startDate,
    endDate: data.endDate,
    startTime: data.startTime,
    minutesPerSession: data.minutesPerSession,
  }).map((s) => ({ moduleId, startsAt: s.startsAt, endsAt: s.endsAt, durationMinutes: s.durationMinutes }));
}

// ─── Module ─────────────────────────────────────────────────────────────────

export async function createModuleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.createOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const result = await parseModuleForm(formData, actor);
  if ("state" in result) return result.state;
  const { data } = result;

  const db = getDb();
  const id = crypto.randomUUID();
  const isAdmin = hasPermission(actor.role, "modules.manageAll");
  const sessions = sessionRows(id, data);

  // Bei gleichzeitigem Anlegen kann die Nummer kollidieren – dann einmal neu versuchen.
  for (let attempt = 0; ; attempt++) {
    try {
      await db.batch([
        db.insert(schema.modules).values({
          id,
          number: await nextModuleNumber(),
          ...moduleValues(data),
          totalMinutes: 0,
          status: isAdmin ? (data.status ?? "DRAFT") : "DRAFT",
          createdById: actor.id,
        }),
        db.insert(schema.moduleSupervisors).values(supervisorRows(id, data)),
        ...(sessions.length ? [db.insert(schema.moduleSessions).values(sessions)] : []),
        recomputeTotalStatement(id),
      ]);
      break;
    } catch (error) {
      if (attempt === 0 && String(error).includes("modules.number")) continue;
      throw error;
    }
  }

  await audit({ actorId: actor.id, action: "module.create", entityType: "Module", entityId: id, metadata: { title: data.title, sessions: sessions.length } });
  revalidateModule();
  redirect(`/module/${id}?angelegt=1`);
}

export async function updateModuleAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.createOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const existing = await getManageableModule(id, actor);
  if (!existing) return { message: NOT_FOUND };

  const result = await parseModuleForm(formData, actor, existing);
  if ("state" in result) return result.state;
  const { data } = result;
  const isAdmin = hasPermission(actor.role, "modules.manageAll");

  // Termine nur neu erzeugen, wenn sich das Terminmodell geändert hat,
  // es kein individuelles Modell ist und noch keine Anwesenheit erfasst wurde.
  const db = getDb();
  const firstSession = await db.query.moduleSessions.findFirst({
    where: eq(schema.moduleSessions.moduleId, id),
    orderBy: (s, { asc }) => asc(s.startsAt),
  });
  const scheduleChanged =
    existing.scheduleType !== data.scheduleType ||
    existing.startDate !== data.startDate ||
    (existing.endDate ?? null) !== (data.scheduleType === "ONCE" ? null : data.endDate) ||
    existing.defaultStartTime !== data.startTime ||
    existing.minutesPerSession !== data.minutesPerSession ||
    !firstSession;
  const attendanceExists = await hasAttendance(id);
  const regenerate = scheduleChanged && data.scheduleType !== "CUSTOM" && !attendanceExists;
  const sessions = regenerate ? sessionRows(id, data) : [];

  await db.batch([
    db
      .update(schema.modules)
      .set({ ...moduleValues(data), ...(isAdmin && data.status ? { status: data.status } : {}) })
      .where(eq(schema.modules.id, id)),
    db.delete(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.moduleId, id)),
    db.insert(schema.moduleSupervisors).values(supervisorRows(id, data)),
    ...(regenerate ? [db.delete(schema.moduleSessions).where(eq(schema.moduleSessions.moduleId, id))] : []),
    ...(sessions.length ? [db.insert(schema.moduleSessions).values(sessions)] : []),
    recomputeTotalStatement(id),
  ]);

  await audit({
    actorId: actor.id,
    action: "module.update",
    entityType: "Module",
    entityId: id,
    metadata: { regeneratedSessions: regenerate ? sessions.length : null, statusFrom: existing.status, statusTo: data.status ?? existing.status },
  });
  revalidateModule(id);

  let message = "Änderungen gespeichert.";
  if (regenerate && firstSession) message += ` Die Termine wurden neu erzeugt (${sessions.length}).`;
  if (scheduleChanged && attendanceExists && data.scheduleType !== "CUSTOM")
    message += " Da bereits Anwesenheiten erfasst sind, wurden die Termine nicht automatisch geändert. Bitte einzeln anpassen.";
  return { ok: true, message, values: formValues(formData) };
}

export async function deleteModuleAction(id: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.manageAll");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const [enrollment] = await db
    .select({ id: schema.enrollments.id })
    .from(schema.enrollments)
    .where(eq(schema.enrollments.moduleId, id))
    .limit(1);
  if (enrollment || (await hasAttendance(id))) {
    return { message: "Das Modul hat bereits Anmeldungen. Bitte stattdessen deaktivieren, damit die Daten erhalten bleiben." };
  }
  const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, id) });
  if (!mod) return { message: NOT_FOUND };
  await db.delete(schema.modules).where(eq(schema.modules.id, id));
  await audit({ actorId: actor.id, action: "module.delete", entityType: "Module", entityId: id, metadata: { title: mod.title, number: mod.number } });
  revalidateModule();
  redirect("/module?geloescht=1");
}

// ─── Termine ────────────────────────────────────────────────────────────────

async function sessionForActor(sessionId: string, actor: SessionUser) {
  const session = await getDb().query.moduleSessions.findFirst({ where: eq(schema.moduleSessions.id, sessionId) });
  if (!session) return null;
  const mod = await getManageableModule(session.moduleId, actor);
  return mod ? { session, mod } : null;
}

export async function addSessionAction(moduleId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.createOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const mod = await getManageableModule(moduleId, actor);
  if (!mod) return { message: NOT_FOUND };
  const parsed = sessionSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  const { day, time, hours, location } = parsed.data;
  const durationMinutes = Math.round(hours * 60);
  const startsAt = zonedToUtc(day, time);
  const db = getDb();
  await db.batch([
    db.insert(schema.moduleSessions).values({
      moduleId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + durationMinutes * 60000),
      durationMinutes,
      location,
    }),
    recomputeTotalStatement(moduleId),
  ]);
  await audit({ actorId: actor.id, action: "session.create", entityType: "Module", entityId: moduleId, metadata: { day, time, durationMinutes } });
  revalidateModule(moduleId);
  return { ok: true, message: "Termin hinzugefügt." };
}

export async function toggleSessionCancelledAction(sessionId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.createOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const found = await sessionForActor(sessionId, actor);
  if (!found) return { message: NOT_FOUND };
  const cancelled = !found.session.cancelled;
  const db = getDb();
  await db.batch([
    db.update(schema.moduleSessions).set({ cancelled }).where(eq(schema.moduleSessions.id, sessionId)),
    recomputeTotalStatement(found.session.moduleId),
  ]);
  const { day, time } = utcToZoned(found.session.startsAt);
  await audit({
    actorId: actor.id,
    action: cancelled ? "session.cancel" : "session.restore",
    entityType: "Module",
    entityId: found.session.moduleId,
    metadata: { day, time },
  });
  revalidateModule(found.session.moduleId);
  return { ok: true, message: cancelled ? "Termin abgesagt." : "Termin wieder aufgenommen." };
}

export async function deleteSessionAction(sessionId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("modules.createOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const found = await sessionForActor(sessionId, actor);
  if (!found) return { message: NOT_FOUND };
  const db = getDb();
  const [att] = await db
    .select({ id: schema.attendances.id })
    .from(schema.attendances)
    .where(eq(schema.attendances.sessionId, sessionId))
    .limit(1);
  if (att) return { message: "Für diesen Termin ist bereits Anwesenheit erfasst. Bitte stattdessen absagen." };

  await db.batch([
    db.delete(schema.moduleSessions).where(eq(schema.moduleSessions.id, sessionId)),
    recomputeTotalStatement(found.session.moduleId),
  ]);
  const { day, time } = utcToZoned(found.session.startsAt);
  await audit({ actorId: actor.id, action: "session.delete", entityType: "Module", entityId: found.session.moduleId, metadata: { day, time } });
  revalidateModule(found.session.moduleId);
  return { ok: true, message: "Termin gelöscht." };
}
