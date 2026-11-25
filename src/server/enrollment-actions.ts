"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { canManageModule } from "@/lib/auth/permissions";
import { assertPermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { ACTIVE_STATUSES, fillSeats, findTimeConflict, getOpenPhase } from "@/lib/services/enrollments";
import { zonedToUtc } from "@/lib/time";
import { formObject, formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { phaseSchema } from "@/lib/validation/registration";
import { handleAuthError } from "./action-utils";

function revalidateAll(moduleId?: string) {
  revalidatePath("/admin/anmeldungen", "layout");
  revalidatePath("/schueler", "layout");
  revalidatePath("/teilnehmer");
  revalidatePath("/dashboard");
  revalidatePath("/module");
  if (moduleId) {
    revalidatePath(`/module/${moduleId}`, "layout");
  }
}

// ─── Anmeldephasen (Administration) ─────────────────────────────────────────

export async function savePhaseAction(schoolYearId: string, phaseId: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = phaseSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const { name, opensDay, opensTime, closesDay, closesTime } = parsed.data;
  const values = { name, opensAt: zonedToUtc(opensDay, opensTime), closesAt: zonedToUtc(closesDay, closesTime) };
  const db = getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, schoolYearId) });
  if (!year) return { message: "Schuljahr nicht gefunden." };

  const id = phaseId ?? crypto.randomUUID();
  if (phaseId) {
    // Bearbeiten öffnet eine vorzeitig geschlossene Phase wieder, wenn das Ende in der Zukunft liegt.
    await db
      .update(schema.registrationPhases)
      .set({ ...values, status: "PLANNED" })
      .where(and(eq(schema.registrationPhases.id, phaseId), eq(schema.registrationPhases.schoolYearId, schoolYearId)));
  } else {
    await db.insert(schema.registrationPhases).values({ id, schoolYearId, ...values });
  }
  await audit({ actorId: actor.id, action: phaseId ? "phase.update" : "phase.create", entityType: "RegistrationPhase", entityId: id, metadata: { name } });
  revalidateAll();
  return { ok: true, message: phaseId ? "Anmeldephase gespeichert." : `Anmeldephase „${name}“ angelegt.`, values: phaseId ? formValues(formData) : undefined };
}

/** Phase sofort öffnen (Beginn = jetzt) oder vorzeitig schließen. */
export async function setPhaseOpenAction(phaseId: string, open: boolean): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const phase = await db.query.registrationPhases.findFirst({ where: eq(schema.registrationPhases.id, phaseId) });
  if (!phase) return { message: "Anmeldephase nicht gefunden." };
  const now = new Date();
  if (open) {
    if (phase.closesAt <= now) return { message: "Das Ende der Phase liegt in der Vergangenheit. Bitte zuerst das Ende verschieben." };
    await db.update(schema.registrationPhases).set({ status: "OPEN", opensAt: phase.opensAt < now ? phase.opensAt : now }).where(eq(schema.registrationPhases.id, phaseId));
  } else {
    await db.update(schema.registrationPhases).set({ status: "CLOSED" }).where(eq(schema.registrationPhases.id, phaseId));
  }
  await audit({ actorId: actor.id, action: open ? "phase.open" : "phase.close", entityType: "RegistrationPhase", entityId: phaseId, metadata: { name: phase.name } });
  revalidateAll();
  return { ok: true, message: open ? "Anmeldung ist freigeschaltet." : "Anmeldung ist geschlossen." };
}

export async function deletePhaseAction(phaseId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  await getDb().delete(schema.registrationPhases).where(eq(schema.registrationPhases.id, phaseId));
  await audit({ actorId: actor.id, action: "phase.delete", entityType: "RegistrationPhase", entityId: phaseId });
  revalidateAll();
  return { ok: true, message: "Anmeldephase gelöscht." };
}

// ─── Anmeldung durch Schüler ────────────────────────────────────────────────

/** Verbindliche Anmeldung eines Schülers zu einem Modul. */
export async function enrollAction(moduleId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.self");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const e = schema.enrollments;
  const [year, mod] = await Promise.all([getActiveSchoolYear(), db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId) })]);
  if (!year || !mod || mod.schoolYearId !== year.id || mod.status !== "OPEN") return { message: "Für dieses Modul ist keine Anmeldung möglich." };
  if (!(await getOpenPhase(year.id))) return { message: "Die Anmeldung ist derzeit nicht freigeschaltet." };

  const existing = await db.query.enrollments.findFirst({ where: and(eq(e.studentId, actor.id), eq(e.moduleId, moduleId)) });
  if (existing && (ACTIVE_STATUSES as readonly string[]).includes(existing.status)) return { message: "Du bist für dieses Modul bereits angemeldet." };
  if (existing?.status === "NOT_ASSIGNED") return { message: "Für dieses Modul wurdest du nicht zugeteilt. Bitte wende dich an die Administration." };

  const conflict = await findTimeConflict(actor.id, moduleId);
  if (conflict) return { message: `Die Termine überschneiden sich mit „${conflict}“, für das du bereits angemeldet bist.` };

  // Eine frühere Abmeldung wird durch die neue Anmeldung ersetzt (eine Zeile pro Schüler und Modul).
  if (existing) await db.delete(e).where(eq(e.id, existing.id));

  const id = crypto.randomUUID();
  const now = Date.now();
  let status: "ASSIGNED" | "REGISTERED" | "WAITLISTED";
  if (year.allocationMode === "ADMIN_ONLY") {
    await db.insert(e).values({ id, studentId: actor.id, moduleId, status: "REGISTERED", changedById: actor.id });
    status = "REGISTERED";
  } else {
    // Atomar: nur einfügen, solange noch ein Platz frei ist (verhindert Überbuchung bei gleichzeitigen Anmeldungen).
    const result = await db.run(sql`
      insert into ${e} (id, student_id, module_id, status, registered_at, changed_by_id, updated_at)
      select ${id}, ${actor.id}, ${moduleId}, 'ASSIGNED', ${now}, ${actor.id}, ${now}
      where (select count(*) from ${e} where module_id = ${moduleId} and status = 'ASSIGNED')
          < (select max_participants from ${schema.modules} where id = ${moduleId})`);
    if (result.meta.changes > 0) {
      status = "ASSIGNED";
    } else if (year.waitlistEnabled) {
      await db.run(sql`
        insert into ${e} (id, student_id, module_id, status, registered_at, waitlist_position, changed_by_id, updated_at)
        values (${id}, ${actor.id}, ${moduleId}, 'WAITLISTED', ${now},
          (select coalesce(max(waitlist_position), 0) + 1 from ${e} where module_id = ${moduleId}), ${actor.id}, ${now})`);
      status = "WAITLISTED";
    } else {
      return { message: "Das Modul ist leider ausgebucht." };
    }
  }

  await audit({ actorId: actor.id, action: "enrollment.create", entityType: "Module", entityId: moduleId, metadata: { status } });
  revalidateAll(moduleId);
  const messages = {
    ASSIGNED: `Du bist für „${mod.title}“ angemeldet und hast einen Platz.`,
    REGISTERED: `Deine Anmeldung für „${mod.title}“ ist eingegangen. Die Plätze werden von der Administration vergeben.`,
    WAITLISTED: `„${mod.title}“ ist ausgebucht. Du stehst auf der Warteliste und rückst automatisch nach, wenn ein Platz frei wird.`,
  };
  return { ok: true, message: messages[status] };
}

/** Selbstabmeldung, nur wenn im Schuljahr erlaubt und die Anmeldephase offen ist. */
export async function withdrawAction(moduleId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.self");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const e = schema.enrollments;
  const year = await getActiveSchoolYear();
  const enrollment = await db.query.enrollments.findFirst({
    where: and(eq(e.studentId, actor.id), eq(e.moduleId, moduleId), inArray(e.status, [...ACTIVE_STATUSES])),
    with: { module: true },
  });
  if (!year || !enrollment || enrollment.module.schoolYearId !== year.id) return { message: "Anmeldung nicht gefunden." };
  // Ein Wartelistenplatz darf immer freigegeben werden, eine Zuteilung nur mit Berechtigung.
  if (enrollment.status !== "WAITLISTED" && (!year.allowSelfWithdrawal || !(await getOpenPhase(year.id)))) {
    return { message: "Anmeldungen sind verbindlich. Änderungen sind nur über die Administration möglich." };
  }
  await db.update(e).set({ status: "WITHDRAWN", waitlistPosition: null, changedById: actor.id }).where(eq(e.id, enrollment.id));
  if (year.allocationMode === "FIRST_COME_FIRST_SERVED" && enrollment.status === "ASSIGNED") await fillSeats(moduleId, null, false);
  await audit({ actorId: actor.id, action: "enrollment.withdraw", entityType: "Module", entityId: moduleId });
  revalidateAll(moduleId);
  return { ok: true, message: "Du hast dich abgemeldet." };
}

// ─── Zuteilung durch die Administration ─────────────────────────────────────

const MANUAL_STATUSES = ["ASSIGNED", "WAITLISTED", "NOT_ASSIGNED", "WITHDRAWN"] as const;
type ManualStatus = (typeof MANUAL_STATUSES)[number];

/** Schüler einem Modul zuordnen (auch ohne vorherige Anmeldung). */
export async function assignStudentAction(moduleId: string, studentId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const e = schema.enrollments;
  const [mod, student] = await Promise.all([
    db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId) }),
    db.query.users.findFirst({ where: and(eq(schema.users.id, studentId), eq(schema.users.role, "STUDENT")) }),
  ]);
  if (!mod || !student) return { message: "Modul oder Schüler nicht gefunden." };
  const existing = await db.query.enrollments.findFirst({ where: and(eq(e.studentId, studentId), eq(e.moduleId, moduleId)) });
  if (existing?.status === "ASSIGNED") return { message: `${student.firstName} ${student.lastName} ist bereits zugeordnet.` };
  const conflict = await findTimeConflict(studentId, moduleId);
  if (existing) {
    await db.update(e).set({ status: "ASSIGNED", waitlistPosition: null, changedById: actor.id }).where(eq(e.id, existing.id));
  } else {
    await db.insert(e).values({ studentId, moduleId, status: "ASSIGNED", changedById: actor.id });
  }
  const [{ n }] = (await db.select({ n: sql<number>`count(*)` }).from(e).where(and(eq(e.moduleId, moduleId), eq(e.status, "ASSIGNED")))) as [{ n: number }];
  await audit({ actorId: actor.id, action: "enrollment.assign", entityType: "Module", entityId: moduleId, metadata: { studentId } });
  revalidateAll(moduleId);
  const notes = [`${student.firstName} ${student.lastName} wurde „${mod.title}“ zugeordnet.`];
  if (n > mod.maxParticipants) notes.push(`Achtung: Das Modul ist jetzt überbucht (${n} von ${mod.maxParticipants}).`);
  if (conflict) notes.push(`Hinweis: Terminüberschneidung mit „${conflict}“.`);
  return { ok: true, message: notes.join(" ") };
}

/** Status einer Anmeldung manuell ändern (Administration). */
export async function setEnrollmentStatusAction(enrollmentId: string, status: ManualStatus): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  if (!MANUAL_STATUSES.includes(status)) return { message: "Ungültiger Status." };
  const db = getDb();
  const e = schema.enrollments;
  const enrollment = await db.query.enrollments.findFirst({ where: eq(e.id, enrollmentId), with: { module: { with: { schoolYear: true } } } });
  if (!enrollment) return { message: "Anmeldung nicht gefunden." };
  await db
    .update(e)
    .set({
      status,
      changedById: actor.id,
      waitlistPosition:
        status === "WAITLISTED"
          ? sql`(select coalesce(max(${e.waitlistPosition}), 0) + 1 from ${e} where ${e.moduleId} = ${enrollment.moduleId})`
          : null,
    })
    .where(eq(e.id, enrollmentId));
  // Wird ein Platz frei, rückt im First-come-Modus die Warteliste nach, solange die Anmeldung offen ist.
  if (enrollment.status === "ASSIGNED" && status !== "ASSIGNED" && enrollment.module.schoolYear.allocationMode === "FIRST_COME_FIRST_SERVED" && (await getOpenPhase(enrollment.module.schoolYearId))) {
    await fillSeats(enrollment.moduleId, actor.id, false);
  }
  await audit({ actorId: actor.id, action: "enrollment.status", entityType: "Module", entityId: enrollment.moduleId, metadata: { studentId: enrollment.studentId, from: enrollment.status, to: status } });
  revalidateAll(enrollment.moduleId);
  return { ok: true, message: "Status geändert." };
}

/** Freie Plätze eines Moduls nach Anmeldezeit vergeben (Warteliste zuerst). */
export async function allocateModuleAction(moduleId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const r = await fillSeats(moduleId, actor.id, true);
  await audit({ actorId: actor.id, action: "enrollment.allocate", entityType: "Module", entityId: moduleId, metadata: r });
  revalidateAll(moduleId);
  return { ok: true, message: allocationMessage(r) };
}

/** Alle Module eines Schuljahres zuteilen. */
export async function allocateYearAction(schoolYearId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const mods = await getDb()
    .select({ id: schema.modules.id })
    .from(schema.modules)
    .where(and(eq(schema.modules.schoolYearId, schoolYearId), inArray(schema.modules.status, ["OPEN", "CLOSED"])));
  const total = { assigned: 0, waitlisted: 0, rejected: 0 };
  for (const m of mods) {
    const r = await fillSeats(m.id, actor.id, true);
    total.assigned += r.assigned;
    total.waitlisted += r.waitlisted;
    total.rejected += r.rejected;
  }
  await audit({ actorId: actor.id, action: "enrollment.allocateAll", entityType: "SchoolYear", entityId: schoolYearId, metadata: total });
  revalidateAll();
  return { ok: true, message: allocationMessage(total) };
}

/** Nach Ende der Anmeldung: offene Anmeldungen und Wartelisten als „nicht zugeteilt“ abschließen. */
export async function finalizeYearAction(schoolYearId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("enrollments.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  if (await getOpenPhase(schoolYearId)) return { message: "Bitte zuerst die laufende Anmeldephase schließen." };
  const db = getDb();
  const e = schema.enrollments;
  const ids = db.select({ id: schema.modules.id }).from(schema.modules).where(eq(schema.modules.schoolYearId, schoolYearId));
  const result = await db
    .update(e)
    .set({ status: "NOT_ASSIGNED", waitlistPosition: null, changedById: actor.id })
    .where(and(inArray(e.moduleId, ids), inArray(e.status, ["REGISTERED", "WAITLISTED"])));
  const changed = result.meta.changes;
  await audit({ actorId: actor.id, action: "enrollment.finalize", entityType: "SchoolYear", entityId: schoolYearId, metadata: { changed } });
  revalidateAll();
  return { ok: true, message: changed ? `${changed} offene Anmeldungen wurden als „nicht zugeteilt“ abgeschlossen.` : "Es gab keine offenen Anmeldungen." };
}

function allocationMessage(r: { assigned: number; waitlisted: number; rejected: number }) {
  if (!r.assigned && !r.waitlisted && !r.rejected) return "Es gab nichts zu verteilen.";
  const parts = [`${r.assigned} zugeordnet`];
  if (r.waitlisted) parts.push(`${r.waitlisted} auf der Warteliste`);
  if (r.rejected) parts.push(`${r.rejected} nicht zugeteilt`);
  return `Zuteilung abgeschlossen: ${parts.join(", ")}.`;
}

/** Für Lehrpersonen: darf der Nutzer die Teilnehmer dieses Moduls sehen? */
export async function canViewParticipants(moduleId: string, actor: { id: string; role: "ADMIN" | "TEACHER" | "STUDENT" }) {
  const sup = await getDb().select({ userId: schema.moduleSupervisors.userId }).from(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.moduleId, moduleId));
  return canManageModule(actor, sup.map((s) => s.userId));
}
