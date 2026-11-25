"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";
import { audit, clientIp as requestIp } from "@/lib/audit";
import { sendMail } from "@/lib/mail";
import { checkRateLimit, registerAttempt, resetAttempts } from "@/lib/rate-limit";
import { hashPassword, verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { createPasswordToken, findValidPasswordToken } from "@/lib/auth/password-tokens";
import {
  createSession,
  getCurrentUser,
  invalidateAllSessions,
  invalidateCurrentSession,
} from "@/lib/auth/session";
import { emailSchema, formValues, passwordSchema, toFieldErrors, type ActionState } from "@/lib/validation/common";

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

async function clientIp(): Promise<string> {
  return (await requestIp()) ?? "unknown";
}

async function findUserByEmail(email: string) {
  await ensureSchema();
  return getDb().query.users.findFirst({ where: eq(schema.users.email, email) });
}

// ─── Anmeldung ──────────────────────────────────────────────────────────────

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Passwort ist erforderlich.").max(128),
});

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };

  const { email, password } = parsed.data;
  const limitKey = `login:${email}:${await clientIp()}`;
  if (!(await checkRateLimit(limitKey, LOGIN_LIMIT))) {
    return { message: "Zu viele fehlgeschlagene Versuche. Bitte in 15 Minuten erneut versuchen.", values: formValues(formData) };
  }

  const user = await findUserByEmail(email);
  const valid = user?.passwordHash
    ? await verifyPassword(user.passwordHash, password)
    : (await verifyDummyPassword(password), false);

  if (!user || !valid) {
    await registerAttempt(limitKey, LOGIN_WINDOW_MS);
    return { message: "E-Mail-Adresse oder Passwort ist falsch.", values: formValues(formData) };
  }
  if (user.status !== "ACTIVE") {
    return { message: "Dieses Konto ist deaktiviert. Bitte an die Administration wenden.", values: formValues(formData) };
  }

  await resetAttempts(limitKey);
  await createSession(user.id);
  await getDb().update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id });

  const next = String(formData.get("next") ?? "");
  // Nur relative Pfade zulassen (Schutz vor Open Redirect).
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  await invalidateCurrentSession();
  if (user) await audit({ actorId: user.id, action: "auth.logout", entityType: "User", entityId: user.id });
  redirect("/login");
}

// ─── Passwort vergessen / zurücksetzen ─────────────────────────────────────

export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { errors: { email: parsed.error.issues[0]?.message }, values: formValues(formData) };

  const limitKey = `reset:${await clientIp()}`;
  if (!(await checkRateLimit(limitKey, 5))) {
    return { message: "Zu viele Anfragen. Bitte später erneut versuchen." };
  }
  await registerAttempt(limitKey, LOGIN_WINDOW_MS);

  const user = await findUserByEmail(parsed.data);
  if (user && user.status !== "INACTIVE") {
    const link = await createPasswordToken(user.id, "PASSWORD_RESET");
    await sendMail({
      to: user.email,
      subject: "ChoiceFTM – Passwort zurücksetzen",
      text: `Hallo ${user.firstName},\n\nüber folgenden Link kannst du ein neues Passwort festlegen. Der Link ist eine Stunde gültig:\n\n${link}\n\nFalls du das nicht angefordert hast, kannst du diese E-Mail ignorieren.`,
    });
    await audit({ actorId: user.id, action: "auth.passwordResetRequested", entityType: "User", entityId: user.id });
  }

  // Immer dieselbe Antwort, damit nicht erkennbar ist, ob ein Konto existiert.
  return {
    ok: true,
    message: "Falls ein Konto mit dieser E-Mail-Adresse existiert, wurde ein Link zum Zurücksetzen versendet.",
  };
}

const resetSchema = z
  .object({ token: z.string().min(10), password: passwordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." });

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = resetSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const record = await findValidPasswordToken(parsed.data.token);
  if (!record) {
    return { message: "Dieser Link ist ungültig oder abgelaufen. Bitte einen neuen Link anfordern." };
  }

  const db = getDb();
  const passwordHash = await hashPassword(parsed.data.password);
  await db.batch([
    db
      .update(schema.users)
      .set({
        passwordHash,
        status: "ACTIVE",
        // Wer den Link aus der E-Mail nutzt, hat seine Adresse bestätigt.
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      })
      .where(eq(schema.users.id, record.userId)),
    db.update(schema.verificationTokens).set({ usedAt: new Date() }).where(eq(schema.verificationTokens.id, record.id)),
    db.delete(schema.sessions).where(eq(schema.sessions.userId, record.userId)),
  ]);
  await audit({ actorId: record.userId, action: "auth.passwordReset", entityType: "User", entityId: record.userId });

  redirect("/login?passwort=geaendert");
}

// ─── Eigenes Passwort ändern ────────────────────────────────────────────────

const changeSchema = z
  .object({ current: z.string().min(1, "Aktuelles Passwort ist erforderlich."), password: passwordSchema, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." });

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const current = await getCurrentUser();
  if (!current) redirect("/login");

  const parsed = changeSchema.safeParse({
    current: formData.get("current"),
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error) };

  const user = await getDb().query.users.findFirst({ where: eq(schema.users.id, current.id) });
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, parsed.data.current))) {
    return { errors: { current: "Das aktuelle Passwort ist falsch." } };
  }

  await getDb()
    .update(schema.users)
    .set({ passwordHash: await hashPassword(parsed.data.password) })
    .where(eq(schema.users.id, user.id));
  await invalidateAllSessions(user.id, true);
  await audit({ actorId: user.id, action: "auth.passwordChanged", entityType: "User", entityId: user.id });
  return { ok: true, message: "Passwort wurde geändert. Andere Sitzungen wurden abgemeldet." };
}
