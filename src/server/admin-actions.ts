"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ROLES } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { assertUser } from "@/lib/auth/session";
import { zonedToUtc } from "@/lib/time";
import {
  checkboxSchema, daySchema, emailSchema, formValues, intSchema, nameSchema, passwordSchema, toFieldErrors,
  type ActionState,
} from "@/lib/validation/common";

// Schuljahre ──────────────────────────────────────────────────────────────────

const optionalDateTime = z
  .string()
  .optional()
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? zonedToUtc(v.slice(0, 10), v.slice(11)).getTime() : null));

const yearSchema = z
  .object({
    name: z.string().trim().min(1, "Name ist erforderlich.").max(40),
    startDate: daySchema("Beginn"),
    endDate: daySchema("Ende"),
    targetHours: intSchema("Stundenziel", 1, 2000),
    registrationStart: optionalDateTime,
    registrationEnd: optionalDateTime,
    active: checkboxSchema,
  })
  .refine((d) => d.endDate > d.startDate, { path: ["endDate"], message: "Das Ende muss nach dem Beginn liegen." })
  .refine((d) => (d.registrationStart === null) === (d.registrationEnd === null), {
    path: ["registrationEnd"],
    message: "Bitte Beginn und Ende des Anmeldezeitraums angeben (oder beide leer lassen).",
  })
  .refine((d) => d.registrationStart === null || d.registrationEnd! > d.registrationStart, {
    path: ["registrationEnd"],
    message: "Das Ende muss nach dem Beginn liegen.",
  });

export async function saveSchoolYearAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const parsed = yearSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const id = String(formData.get("id") ?? "");
  const db = getDb();
  const duplicate = await db.query.schoolYears.findFirst({
    where: id
      ? and(eq(schema.schoolYears.name, parsed.data.name), ne(schema.schoolYears.id, id))
      : eq(schema.schoolYears.name, parsed.data.name),
  });
  if (duplicate) return { errors: { name: "Ein Schuljahr mit diesem Namen gibt es schon." }, values: formValues(formData) };

  const isFirst = !id && !(await db.query.schoolYears.findFirst());
  const values = { ...parsed.data, active: parsed.data.active || isFirst };
  let yearId = id;
  if (id) await db.update(schema.schoolYears).set(values).where(eq(schema.schoolYears.id, id));
  else yearId = (await db.insert(schema.schoolYears).values(values).returning())[0]!.id;
  // Genau ein aktives Schuljahr
  if (values.active)
    await db.update(schema.schoolYears).set({ active: false }).where(ne(schema.schoolYears.id, yearId));
  revalidatePath("/", "layout");
  if (!id) redirect(`/schuljahre/${yearId}?gespeichert=1`);
  return { ok: true, message: "Gespeichert." };
}

/** Anmeldung sofort öffnen (bis Schuljahresende) bzw. sofort schließen. */
export async function setRegistrationAction(yearId: string, open: boolean): Promise<void> {
  await assertUser("ADMIN");
  const db = getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, yearId) });
  if (!year) return;
  const now = Date.now();
  await db
    .update(schema.schoolYears)
    .set(
      open
        ? { registrationStart: now, registrationEnd: Math.max(year.registrationEnd ?? 0, zonedToUtc(year.endDate, "23:59").getTime()) }
        : { registrationEnd: now, registrationStart: Math.min(year.registrationStart ?? now, now) },
    )
    .where(eq(schema.schoolYears.id, yearId));
  revalidatePath("/", "layout");
}

// Benutzer ────────────────────────────────────────────────────────────────────

const userSchema = z.object({
  firstName: nameSchema("Vorname"),
  lastName: nameSchema("Nachname"),
  email: emailSchema,
  role: z.enum(ROLES, { errorMap: () => ({ message: "Bitte eine Rolle wählen." }) }),
  className: z.string().trim().max(20).optional().transform((v) => v || null),
  active: checkboxSchema,
});

export async function saveUserAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const me = await assertUser("ADMIN");
  const id = String(formData.get("id") ?? "");
  const raw = Object.fromEntries(formData);
  const parsed = userSchema
    .extend({ password: id ? z.string().optional() : passwordSchema })
    .safeParse({ ...raw, active: id ? raw.active : "on" });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const { password, ...data } = parsed.data;
  if (data.role !== "STUDENT") data.className = null;

  const db = getDb();
  const clash = await db.query.users.findFirst({ where: eq(schema.users.email, data.email) });
  if (clash && clash.id !== id) return { errors: { email: "Diese E-Mail-Adresse ist schon vergeben." }, values: formValues(formData) };
  if (id === me.id && (data.role !== "ADMIN" || !data.active))
    return { message: "Du kannst dir die Administratorrolle nicht selbst entziehen.", values: formValues(formData) };

  if (id) {
    const newPassword = password?.trim();
    if (newPassword) {
      const check = passwordSchema.safeParse(newPassword);
      if (!check.success) return { errors: { password: check.error.issues[0]!.message }, values: formValues(formData) };
    }
    const existing = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
    if (!existing) return { message: "Benutzer nicht gefunden." };
    const logout = Boolean(newPassword) || (existing.active && !data.active) || existing.role !== data.role;
    await db
      .update(schema.users)
      .set({
        ...data,
        ...(newPassword ? { passwordHash: await hashPassword(newPassword), failedLogins: 0, lockedUntil: null } : {}),
        ...(logout ? { loginKey: crypto.randomUUID() } : {}),
      })
      .where(eq(schema.users.id, id));
    revalidatePath("/benutzer");
    return { ok: true, message: newPassword ? "Gespeichert. Das neue Passwort gilt ab sofort." : "Gespeichert." };
  }
  await db.insert(schema.users).values({ ...data, passwordHash: await hashPassword(password!) });
  revalidatePath("/benutzer");
  redirect("/benutzer?angelegt=1");
}

/**
 * Mehrere Schüler auf einmal anlegen. Eine Zeile pro Person:
 * Vorname;Nachname;E-Mail;Klasse – alle erhalten dasselbe Startpasswort.
 */
export async function importStudentsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const pw = passwordSchema.safeParse(formData.get("password"));
  if (!pw.success) return { errors: { password: pw.error.issues[0]!.message }, values: formValues(formData) };
  const lines = String(formData.get("rows") ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { errors: { rows: "Bitte mindestens eine Zeile eingeben." }, values: formValues(formData) };
  if (lines.length > 500) return { errors: { rows: "Höchstens 500 Zeilen auf einmal." }, values: formValues(formData) };

  const rows: { firstName: string; lastName: string; email: string; className: string | null }[] = [];
  for (const [i, line] of lines.entries()) {
    const [firstName, lastName, email, className] = line.split(/[;,\t]/).map((s) => s.trim());
    const r = z.object({ firstName: nameSchema("Vorname"), lastName: nameSchema("Nachname"), email: emailSchema }).safeParse({ firstName, lastName, email });
    if (!r.success) return { errors: { rows: `Zeile ${i + 1}: ${r.error.issues[0]!.message}` }, values: formValues(formData) };
    rows.push({ ...r.data, className: className || null });
  }
  const db = getDb();
  const existing = new Set((await db.select({ email: schema.users.email }).from(schema.users)).map((u) => u.email));
  const fresh = rows.filter((r, i) => !existing.has(r.email) && rows.findIndex((x) => x.email === r.email) === i);
  const passwordHash = await hashPassword(pw.data);
  // D1 erlaubt höchstens 100 Parameter pro Anweisung → in Paketen zu 5 Zeilen einfügen.
  for (let i = 0; i < fresh.length; i += 5) {
    await db.insert(schema.users).values(
      fresh.slice(i, i + 5).map((r) => ({ ...r, role: "STUDENT" as const, passwordHash, loginKey: crypto.randomUUID() })),
    );
  }
  revalidatePath("/benutzer");
  const skipped = rows.length - fresh.length;
  return { ok: true, message: `${fresh.length} Schüler angelegt${skipped ? `, ${skipped} übersprungen (E-Mail schon vorhanden)` : ""}.` };
}
