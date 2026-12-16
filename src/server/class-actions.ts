"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashPassword } from "@/lib/auth/password";
import { canManageStudent } from "@/lib/auth/permissions";
import { assertUser, AuthorizationError, type SessionUser } from "@/lib/auth/session";
import { parseClasses } from "@/lib/classes";
import { headedClasses } from "@/lib/data";
import { formValues, passwordSchema, type ActionState } from "@/lib/validation/common";
import type { EnrollResult } from "./module-actions";

/**
 * Klassenvorstand: mehr Rechte als eine Lehrperson, weniger als die Administration.
 * Alles hier gilt nur für Schüler der eigenen Klasse(n); Administratoren dürfen es ebenfalls.
 */
async function loadStudent(user: SessionUser, studentId: string) {
  const student = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, studentId) });
  const headed = user.role === "TEACHER" ? await headedClasses(user.id) : [];
  if (!student || !canManageStudent(user, student, headed)) throw new AuthorizationError();
  return student;
}

/** Schüler der eigenen Klasse in ein Modul des Schuljahres eintragen: jederzeit, auch über die Höchstzahl hinaus (mit Hinweis). */
export async function classEnrollAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const student = await loadStudent(user, String(formData.get("studentId") ?? ""));
  const moduleId = String(formData.get("moduleId") ?? "");
  if (!moduleId) return { errors: { moduleId: "Bitte ein Modul wählen." }, values: formValues(formData) };
  const db = await getDb();
  const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId), with: { enrollments: true } });
  if (!mod) return { errors: { moduleId: "Modul nicht gefunden." } };
  if (mod.enrollments.some((e) => e.studentId === student.id)) return { message: `${student.firstName} ist schon in „${mod.title}“ eingetragen.` };
  await db.insert(schema.enrollments).values({ studentId: student.id, moduleId: mod.id }).onConflictDoNothing();
  revalidatePath("/", "layout");
  const n = mod.enrollments.length + 1;
  return {
    ok: true,
    message:
      `${student.firstName} ist in „${mod.title}“ eingetragen.` +
      (n > mod.maxParticipants ? ` Achtung: ${n} Teilnehmer bei höchstens ${mod.maxParticipants}.` : ""),
  };
}

/** Schüler der eigenen Klasse aus einem Modul austragen (bereits erfasste Anwesenheit bleibt gespeichert). */
export async function classUnenrollAction(studentId: string, moduleId: string): Promise<EnrollResult> {
  const user = await assertUser("ADMIN", "TEACHER");
  const student = await loadStudent(user, studentId);
  await (await getDb())
    .delete(schema.enrollments)
    .where(and(eq(schema.enrollments.moduleId, moduleId), eq(schema.enrollments.studentId, student.id)));
  revalidatePath("/", "layout");
  return { ok: true, message: "Ausgetragen." };
}

/** Neues Passwort für einen Schüler der eigenen Klasse (meldet ihn überall ab). */
export async function classResetPasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const student = await loadStudent(user, String(formData.get("studentId") ?? ""));
  const pw = passwordSchema.safeParse(formData.get("password"));
  if (!pw.success) return { errors: { password: pw.error.issues[0]!.message } };
  await (await getDb())
    .update(schema.users)
    .set({ passwordHash: await hashPassword(pw.data), failedLogins: 0, lockedUntil: null, loginKey: crypto.randomUUID() })
    .where(eq(schema.users.id, student.id));
  return { ok: true, message: `Neues Passwort für ${student.firstName} gilt ab sofort. Bitte persönlich weitergeben.` };
}

/** Administration: Klassenvorstände der Klassen eines Schuljahres festlegen (Feld `kv:<Klasse>` = Lehrperson oder leer). */
export async function saveClassHeadsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const db = await getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, String(formData.get("yearId") ?? "")) });
  if (!year) return { message: "Schuljahr nicht gefunden." };
  const classes = parseClasses(year.classes);
  const wanted = classes.map((c) => ({ className: c, teacherId: String(formData.get(`kv:${c}`) ?? "") }));
  const ids = [...new Set(wanted.map((w) => w.teacherId).filter(Boolean))];
  const teachers = ids.length
    ? new Set(
        (
          await db
            .select({ id: schema.users.id })
            .from(schema.users)
            .where(and(inArray(schema.users.id, ids), eq(schema.users.role, "TEACHER"), eq(schema.users.active, true)))
        ).map((t) => t.id),
      )
    : new Set<string>();
  if (classes.length) await db.delete(schema.classHeads).where(inArray(schema.classHeads.className, classes));
  const rows = wanted.filter((w) => teachers.has(w.teacherId));
  for (let i = 0; i < rows.length; i += 40) await db.insert(schema.classHeads).values(rows.slice(i, i + 40));
  revalidatePath("/", "layout");
  return { ok: true, message: `Gespeichert: ${rows.length} von ${classes.length} Klassen haben einen Klassenvorstand.` };
}
