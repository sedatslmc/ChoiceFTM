"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/session";
import { creditedMinutes, type AttendanceStatus } from "@/lib/attendance-rules";
import { getRecordableSession, sessionRoster } from "@/lib/services/attendance";
import { formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { handleAuthError } from "./action-utils";

const STATUSES = ["PRESENT", "ABSENT", "EXCUSED"] as const;

/** Anwesenheit eines Termins speichern (Felder `s:<schülerId>` = Status). */
export async function saveAttendanceAction(sessionId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("attendance.recordOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const found = await getRecordableSession(sessionId, actor);
  if (!found) return { message: "Termin nicht gefunden oder du darfst die Anwesenheit nicht erfassen." };
  const { session, mod } = found;
  if (session.cancelled) return { message: "Der Termin ist abgesagt." };
  if (session.startsAt.getTime() > Date.now() + 15 * 60000) return { message: "Die Anwesenheit kann erst ab Beginn des Termins erfasst werden." };

  const roster = new Set((await sessionRoster(sessionId, mod.id)).map((r) => r.studentId));
  const entries: { studentId: string; status: AttendanceStatus }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("s:") || typeof value !== "string" || value === "") continue;
    const studentId = key.slice(2);
    if (!roster.has(studentId) || !(STATUSES as readonly string[]).includes(value)) return { message: "Ungültige Eingabe." };
    entries.push({ studentId, status: value as AttendanceStatus });
  }
  if (entries.length === 0) return { message: "Bitte mindestens eine Anwesenheit angeben." };

  const db = getDb();
  const a = schema.attendances;
  const statements = entries.map((x) => {
    const minutes = creditedMinutes(x.status, session.durationMinutes);
    return db
      .insert(a)
      .values({ studentId: x.studentId, moduleId: mod.id, sessionId, status: x.status, creditedMinutes: minutes, recordedById: actor.id })
      .onConflictDoUpdate({
        target: [a.sessionId, a.studentId],
        set: { status: x.status, creditedMinutes: minutes, recordedById: actor.id, updatedAt: new Date() },
      });
  });
  await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
  await audit({
    actorId: actor.id,
    action: "attendance.save",
    entityType: "Module",
    entityId: mod.id,
    metadata: { sessionId, present: entries.filter((x) => x.status === "PRESENT").length, total: entries.length },
  });
  revalidatePath(`/module/${mod.id}`, "layout");
  revalidatePath("/anwesenheit");
  revalidatePath("/dashboard");
  revalidatePath("/schueler/stunden");
  revalidatePath("/admin/stunden", "layout");
  const missing = roster.size - entries.length;
  return { ok: true, message: missing > 0 ? `Gespeichert. Für ${missing} Teilnehmer fehlt noch ein Eintrag.` : "Anwesenheit gespeichert." };
}

const adjustmentSchema = z.object({
  hours: z
    .string()
    .trim()
    .min(1, "Bitte Stunden angeben.")
    .transform((v) => Number(v.replace(",", ".")))
    .pipe(
      z
        .number({ invalid_type_error: "Bitte eine Zahl angeben, z. B. 2 oder -1,5." })
        .refine((n) => n !== 0, "Die Korrektur darf nicht 0 sein.")
        .refine((n) => Math.abs(n) <= 500, "Höchstens 500 Stunden."),
    ),
  reason: z.string().trim().min(3, "Bitte eine Begründung angeben.").max(300),
});

/** Manuelle Stundenkorrektur (positiv oder negativ), dokumentiert mit Benutzer und Zeitpunkt. */
export async function addAdjustmentAction(studentId: string, schoolYearId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("hours.adjust");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = adjustmentSchema.safeParse({ hours: formData.get("hours"), reason: formData.get("reason") });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const db = getDb();
  const [student, year] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, studentId) }),
    db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, schoolYearId) }),
  ]);
  if (!student || student.role !== "STUDENT" || !year) return { message: "Schüler oder Schuljahr nicht gefunden." };
  const minutes = Math.round(parsed.data.hours * 60);
  await db.insert(schema.hourAdjustments).values({ studentId, schoolYearId, minutes, reason: parsed.data.reason, createdById: actor.id });
  await audit({ actorId: actor.id, action: "hours.adjust", entityType: "User", entityId: studentId, metadata: { minutes, reason: parsed.data.reason } });
  revalidatePath("/admin/stunden", "layout");
  revalidatePath("/schueler/stunden");
  return { ok: true, message: `Korrektur über ${minutes > 0 ? "+" : ""}${String(parsed.data.hours).replace(".", ",")} h gespeichert.` };
}

