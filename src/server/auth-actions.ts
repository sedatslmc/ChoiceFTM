"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { registrationClasses } from "@/lib/data";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { assertUser, endLogin, startLogin } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { needsSetup } from "@/lib/setup";
import { isStudentEmail, STUDENT_EMAIL_DOMAIN } from "@/lib/student-email";
import { emailSchema, formValues, nameSchema, passwordSchema, toFieldErrors, type ActionState } from "@/lib/validation/common";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

/** Nur interne Pfade als Weiterleitungsziel zulassen (kein Open Redirect). */
function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export async function loginAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email: emailSchema, password: z.string().min(1, "Bitte das Passwort eingeben.") }).safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  await ensureSchema();
  const db = getDb();
  const { email, password } = parsed.data;
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  const fail: ActionState = { message: "E-Mail-Adresse oder Passwort ist falsch.", values: formValues(formData) };

  if (!user) {
    await verifyDummyPassword(password);
    return fail;
  }
  if (user.lockedUntil && user.lockedUntil > Date.now()) {
    return { message: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.", values: formValues(formData) };
  }
  if (!(await verifyPassword(user.passwordHash, password))) {
    const failed = user.failedLogins + 1;
    await db
      .update(schema.users)
      .set(failed >= MAX_FAILED ? { failedLogins: 0, lockedUntil: Date.now() + LOCK_MS } : { failedLogins: failed })
      .where(eq(schema.users.id, user.id));
    return fail;
  }
  if (!user.active) return { message: "Dieses Konto ist deaktiviert. Bitte wende dich an die Administration." };

  if (user.failedLogins || user.lockedUntil)
    await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  await startLogin(user);
  redirect(safeNext(formData.get("next")));
}

export async function logoutAction(): Promise<void> {
  await endLogin();
  redirect("/login");
}

/** Ersteinrichtung: legt das erste Administratorkonto an (nur solange es keine Benutzer gibt). */
export async function setupAction(_: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await needsSetup())) redirect("/login");
  const parsed = z
    .object({
      firstName: nameSchema("Vorname"),
      lastName: nameSchema("Nachname"),
      email: emailSchema,
      password: passwordSchema,
      confirm: z.string(),
      code: z.string().optional(),
    })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  const setupCode = env("SETUP_CODE");
  if (setupCode && parsed.data.code?.trim() !== setupCode)
    return { errors: { code: "Der Einrichtungscode stimmt nicht." }, values: formValues(formData) };

  const { firstName, lastName, email, password } = parsed.data;
  const [user] = await getDb()
    .insert(schema.users)
    .values({ firstName, lastName, email, role: "ADMIN", passwordHash: await hashPassword(password) })
    .returning();
  await startLogin(user!);
  redirect("/schuljahre?willkommen=1");
}

export async function changePasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const me = await assertUser();
  const parsed = z
    .object({ current: z.string().min(1, "Bitte das aktuelle Passwort eingeben."), password: passwordSchema, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const db = getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, me.id) });
  if (!user || !(await verifyPassword(user.passwordHash, parsed.data.current)))
    return { errors: { current: "Das aktuelle Passwort ist falsch." } };

  // Neuer login_key meldet alle anderen Geräte ab; dieses Gerät bekommt ein neues Cookie.
  const loginKey = crypto.randomUUID();
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(parsed.data.password), loginKey })
    .where(eq(schema.users.id, me.id));
  await startLogin({ id: me.id, loginKey });
  return { ok: true, message: "Passwort geändert. Andere Geräte wurden abgemeldet." };
}

/**
 * Selbstregistrierung für Schüler: nur mit Schul-E-Mail-Adresse, Name wird aus der Adresse
 * übernommen (im Formular änderbar), eigenes Passwort. Danach direkt angemeldet.
 */
export async function registerAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      email: emailSchema.refine(isStudentEmail, `Bitte deine Schul-E-Mail-Adresse verwenden (vorname.nachname@${STUDENT_EMAIL_DOMAIN}).`),
      firstName: nameSchema("Vorname"),
      lastName: nameSchema("Nachname"),
      className: z.string().trim().min(1, "Bitte deine Klasse wählen."),
      password: passwordSchema,
      confirm: z.string(),
    })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  await ensureSchema();
  const db = getDb();
  const { confirm: _c, password, ...data } = parsed.data;
  if (!(await registrationClasses()).includes(data.className))
    return { errors: { className: "Bitte deine Klasse aus der Liste wählen." }, values: formValues(formData) };
  void _c;
  if (await db.query.users.findFirst({ where: eq(schema.users.email, data.email) }))
    return { errors: { email: "Für diese Adresse gibt es schon ein Konto. Bitte melde dich an." }, values: formValues(formData) };
  const [user] = await db
    .insert(schema.users)
    .values({ ...data, role: "STUDENT", passwordHash: await hashPassword(password) })
    .onConflictDoNothing()
    .returning();
  if (!user) return { errors: { email: "Für diese Adresse gibt es schon ein Konto. Bitte melde dich an." }, values: formValues(formData) };
  await startLogin(user);
  redirect("/dashboard");
}
