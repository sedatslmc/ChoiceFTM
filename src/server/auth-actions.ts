"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { registrationClasses } from "@/lib/data";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";
import { CODE_MESSAGES, CODE_RESEND_MS, CODE_TTL_MS, checkCode, generateCode, hashCode } from "@/lib/auth/codes";
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { mailEnabled, sendMail } from "@/lib/mail";
import type { User } from "@/db/schema";
import { AuthorizationError, endLogin, getRealUser, startLogin } from "@/lib/auth/session";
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

  if (!user.emailVerified) {
    if (mailEnabled()) {
      await issueCode(user, "VERIFY");
      redirect(`/registrieren/bestaetigen?email=${encodeURIComponent(user.email)}`);
    }
    // Mailversand inzwischen abgeschaltet: Konto nicht dauerhaft aussperren.
    await db.update(schema.users).set({ emailVerified: true }).where(eq(schema.users.id, user.id));
  }

  if (user.failedLogins || user.lockedUntil)
    await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, user.id));
  await startLogin(user);
  redirect(safeNext(formData.get("next")));
}

export async function logoutAction(): Promise<void> {
  await endLogin();
  redirect("/login");
}

/** Abmelden auf allen Geräten: neuer login_key macht jedes ausgestellte Login-Cookie ungültig. */
export async function logoutEverywhereAction(): Promise<void> {
  const me = await assertSelf();
  await getDb().update(schema.users).set({ loginKey: crypto.randomUUID() }).where(eq(schema.users.id, me.id));
  await endLogin();
  redirect("/login?abgemeldet=1");
}

// E-Mail-Codes ────────────────────────────────────────────────────────────────

type CodeUser = Pick<User, "id" | "email" | "firstName" | "codeSentAt">;

/**
 * Erzeugt einen neuen Code, speichert seinen Hash und verschickt ihn.
 * Höchstens ein Code pro Minute und Konto (Schutz vor Mail-Flut).
 */
async function issueCode(user: CodeUser, purpose: "VERIFY" | "RESET"): Promise<"sent" | "wait" | "failed"> {
  const now = Date.now();
  if (user.codeSentAt && now - user.codeSentAt < CODE_RESEND_MS) return "wait";
  const code = generateCode();
  await getDb()
    .update(schema.users)
    .set({ codeHash: await hashCode(user.id, code), codePurpose: purpose, codeExpires: now + CODE_TTL_MS, codeAttempts: 0, codeSentAt: now })
    .where(eq(schema.users.id, user.id));
  const verify = purpose === "VERIFY";
  const ok = await sendMail({
    to: user.email,
    subject: verify ? `${code} ist dein ChoiceFTM-Bestätigungscode` : `${code} ist dein Code zum Zurücksetzen des Passworts`,
    text: [
      `Hallo ${user.firstName},`,
      verify
        ? "bitte bestätige deine Schul-E-Mail-Adresse mit diesem Code:"
        : "mit diesem Code kannst du ein neues Passwort für ChoiceFTM festlegen:",
      code,
      "Der Code ist 15 Minuten gültig.",
      verify
        ? "Wenn du dich nicht bei ChoiceFTM registriert hast, kannst du diese Mail ignorieren. Ohne den Code wird kein Konto aktiviert."
        : "Wenn du das nicht angefordert hast, kannst du diese Mail ignorieren. Dein Passwort bleibt unverändert.",
    ].join("\n\n"),
  });
  return ok ? "sent" : "failed";
}

async function countFailedAttempt(userId: string, attempts: number) {
  await getDb().update(schema.users).set({ codeAttempts: attempts + 1 }).where(eq(schema.users.id, userId));
}

const clearCode = { codeHash: null, codePurpose: null, codeExpires: null, codeAttempts: 0 } as const;

/** Registrierung abschließen: Code aus der Mail eingeben. */
export async function verifyEmailAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email: emailSchema, code: z.string().trim().min(1, "Bitte den Code eingeben.") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  await ensureSchema();
  const db = getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email) });
  if (!user || user.emailVerified) return { message: CODE_MESSAGES.none, values: formValues(formData) };
  const result = await checkCode(user.id, user, "VERIFY", parsed.data.code);
  if (result !== "ok") {
    if (result === "wrong") await countFailedAttempt(user.id, user.codeAttempts);
    return { errors: { code: CODE_MESSAGES[result] }, values: formValues(formData) };
  }
  const [fresh] = await db.update(schema.users).set({ ...clearCode, emailVerified: true }).where(eq(schema.users.id, user.id)).returning();
  await startLogin(fresh!);
  redirect("/dashboard?willkommen=1");
}

/** Neuen Bestätigungscode anfordern. */
export async function resendVerifyCodeAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { message: "Bitte eine gültige E-Mail-Adresse angeben." };
  await ensureSchema();
  const user = await getDb().query.users.findFirst({ where: eq(schema.users.email, email.data) });
  if (!user || user.emailVerified || !mailEnabled()) return { ok: true, message: "Falls ein Konto auf Bestätigung wartet, ist ein neuer Code unterwegs." };
  const r = await issueCode(user, "VERIFY");
  if (r === "wait") return { message: "Bitte warte eine Minute, bevor du einen neuen Code anforderst." };
  if (r === "failed") return { message: "Die Mail konnte nicht verschickt werden. Bitte versuche es später erneut." };
  return { ok: true, message: "Neuer Code verschickt. Schau auch im Spam-Ordner nach." };
}

/** Passwort vergessen, Schritt 1: Code an die Adresse schicken (gleiche Antwort, ob es das Konto gibt oder nicht). */
export async function requestPasswordResetAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { errors: { email: "Bitte eine gültige E-Mail-Adresse eingeben." }, values: formValues(formData) };
  if (!mailEnabled()) return { message: "Der Mailversand ist nicht eingerichtet. Bitte wende dich an die Administration." };
  await ensureSchema();
  const user = await getDb().query.users.findFirst({ where: eq(schema.users.email, email.data) });
  if (user?.active) {
    const r = await issueCode(user, "RESET");
    if (r === "wait") return { message: "Bitte warte eine Minute, bevor du einen neuen Code anforderst.", values: formValues(formData) };
  }
  redirect(`/passwort-vergessen?email=${encodeURIComponent(email.data)}`);
}

/** Passwort vergessen, Schritt 2: Code eingeben und neues Passwort festlegen. */
export async function resetPasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z
    .object({ email: emailSchema, code: z.string().trim().min(1, "Bitte den Code eingeben."), password: passwordSchema, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  await ensureSchema();
  const db = getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email) });
  if (!user || !user.active) return { errors: { code: CODE_MESSAGES.wrong }, values: formValues(formData) };
  const result = await checkCode(user.id, user, "RESET", parsed.data.code);
  if (result !== "ok") {
    if (result === "wrong") await countFailedAttempt(user.id, user.codeAttempts);
    return { errors: { code: CODE_MESSAGES[result] }, values: formValues(formData) };
  }
  // Neues Passwort, neuer login_key (alle Geräte abgemeldet), Sperre aufgehoben, Adresse damit bestätigt.
  const [fresh] = await db
    .update(schema.users)
    .set({
      ...clearCode,
      passwordHash: await hashPassword(parsed.data.password),
      loginKey: crypto.randomUUID(),
      emailVerified: true,
      failedLogins: 0,
      lockedUntil: null,
    })
    .where(eq(schema.users.id, user.id))
    .returning();
  await startLogin(fresh!);
  redirect("/dashboard?passwort=1");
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

/** Immer das eigene Konto, auch wenn ein Administrator im Präsentationsmodus eine andere Ansicht gewählt hat. */
async function assertSelf() {
  const me = await getRealUser();
  if (!me) throw new AuthorizationError();
  return me;
}

export async function changePasswordAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const me = await assertSelf();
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
  void _c;
  if (!(await registrationClasses()).includes(data.className))
    return { errors: { className: "Bitte deine Klasse aus der Liste wählen." }, values: formValues(formData) };
  const withMail = mailEnabled();
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, data.email) });
  // Ein noch nicht bestätigtes Konto darf neu registriert werden: So kann niemand eine
  // fremde Adresse blockieren, indem er sie zuerst registriert.
  if (existing && (existing.emailVerified || existing.role !== "STUDENT"))
    return { errors: { email: "Für diese Adresse gibt es schon ein Konto. Bitte melde dich an." }, values: formValues(formData) };

  const values = { ...data, role: "STUDENT" as const, passwordHash: await hashPassword(password), emailVerified: !withMail };
  const [user] = existing
    ? await db
        .update(schema.users)
        .set({ ...values, loginKey: crypto.randomUUID() })
        .where(eq(schema.users.id, existing.id))
        .returning()
    : await db.insert(schema.users).values(values).onConflictDoNothing().returning();
  if (!user) return { errors: { email: "Für diese Adresse gibt es schon ein Konto. Bitte melde dich an." }, values: formValues(formData) };

  if (withMail) {
    const r = await issueCode(user, "VERIFY");
    if (r === "failed") return { message: "Die Bestätigungsmail konnte nicht verschickt werden. Bitte versuche es später erneut.", values: formValues(formData) };
    redirect(`/registrieren/bestaetigen?email=${encodeURIComponent(user.email)}`);
  }
  await startLogin(user);
  redirect("/dashboard");
}
