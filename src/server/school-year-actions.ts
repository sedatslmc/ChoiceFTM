"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/session";
import { formObject, formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { hourTargetSchema, schoolYearSchema } from "@/lib/validation/school-years";
import { handleAuthError } from "./action-utils";

const NAME_TAKEN = "Ein Schuljahr mit dieser Bezeichnung existiert bereits.";

async function nameTaken(name: string, exceptId?: string) {
  const t = schema.schoolYears;
  const [row] = await getDb()
    .select({ id: t.id })
    .from(t)
    .where(exceptId ? and(eq(t.name, name), ne(t.id, exceptId)) : eq(t.name, name))
    .limit(1);
  return Boolean(row);
}

export async function createSchoolYearAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("schoolYears.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = schoolYearSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  if (await nameTaken(parsed.data.name)) return { errors: { name: NAME_TAKEN }, values: formValues(formData) };

  const id = crypto.randomUUID();
  await getDb()
    .insert(schema.schoolYears)
    .values({ id, ...parsed.data, status: "NEW" });
  await audit({ actorId: actor.id, action: "schoolYear.create", entityType: "SchoolYear", entityId: id, metadata: { name: parsed.data.name } });
  revalidatePath("/admin/schuljahre");
  redirect(`/admin/schuljahre/${id}?angelegt=1`);
}

export async function updateSchoolYearAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("schoolYears.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = schoolYearSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  if (await nameTaken(parsed.data.name, id)) return { errors: { name: NAME_TAKEN }, values: formValues(formData) };

  await getDb().update(schema.schoolYears).set(parsed.data).where(eq(schema.schoolYears.id, id));
  await audit({ actorId: actor.id, action: "schoolYear.update", entityType: "SchoolYear", entityId: id });
  revalidatePath("/admin/schuljahre");
  revalidatePath(`/admin/schuljahre/${id}`);
  return { ok: true, message: "Änderungen gespeichert.", values: formValues(formData) };
}

/**
 * Status ändern. Es ist immer höchstens ein Schuljahr aktiv: Beim Aktivieren
 * wird das bisher aktive Schuljahr auf inaktiv gesetzt. Daten bleiben erhalten.
 */
export async function setSchoolYearStatusAction(
  id: string,
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED",
): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("schoolYears.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const db = getDb();
  const t = schema.schoolYears;
  const year = await db.query.schoolYears.findFirst({ where: eq(t.id, id) });
  if (!year) return { message: "Schuljahr wurde nicht gefunden." };
  if (status === "ARCHIVED" && year.status === "ACTIVE") {
    return { message: "Ein aktives Schuljahr kann nicht archiviert werden. Bitte zuerst deaktivieren." };
  }

  if (status === "ACTIVE") {
    await db.batch([
      db.update(t).set({ status: "INACTIVE" }).where(and(eq(t.status, "ACTIVE"), ne(t.id, id))),
      db.update(t).set({ status: "ACTIVE" }).where(eq(t.id, id)),
    ]);
  } else {
    await db.update(t).set({ status }).where(eq(t.id, id));
  }
  await audit({ actorId: actor.id, action: `schoolYear.${status.toLowerCase()}`, entityType: "SchoolYear", entityId: id });
  revalidatePath("/admin/schuljahre");
  revalidatePath(`/admin/schuljahre/${id}`);
  revalidatePath("/dashboard");
  const labels = { ACTIVE: "aktiviert", INACTIVE: "deaktiviert", ARCHIVED: "archiviert" };
  return { ok: true, message: `Schuljahr ${year.name} wurde ${labels[status]}.` };
}

/** Individuelles Stundensoll eines Schülers setzen (leer = Standard des Schuljahres). */
export async function setStudentHourTargetAction(
  studentId: string,
  schoolYearId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("schoolYears.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = hourTargetSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  const db = getDb();
  const student = await db.query.users.findFirst({ where: eq(schema.users.id, studentId) });
  if (!student || student.role !== "STUDENT") return { message: "Nur für Schüler möglich." };

  const t = schema.studentHourTargets;
  const where = and(eq(t.studentId, studentId), eq(t.schoolYearId, schoolYearId));
  const { targetHours, reason } = parsed.data;
  if (targetHours === null) {
    await db.delete(t).where(where);
  } else {
    await db
      .insert(t)
      .values({ studentId, schoolYearId, targetHours, reason: reason || null })
      .onConflictDoUpdate({ target: [t.studentId, t.schoolYearId], set: { targetHours, reason: reason || null } });
  }
  await audit({
    actorId: actor.id,
    action: "hourTarget.set",
    entityType: "User",
    entityId: studentId,
    metadata: { schoolYearId, targetHours, reason: reason || null },
  });
  revalidatePath(`/admin/benutzer/${studentId}`);
  return {
    ok: true,
    message: targetHours === null ? "Es gilt wieder das Standard-Stundenziel." : `Individuelles Stundenziel: ${targetHours} Stunden.`,
    values: formValues(formData),
  };
}
