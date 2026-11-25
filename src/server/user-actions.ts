"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema, type Database } from "@/db";
import { audit } from "@/lib/audit";
import { sendMail } from "@/lib/mail";
import { hashPassword } from "@/lib/auth/password";
import { createPasswordToken } from "@/lib/auth/password-tokens";
import { AuthorizationError, assertPermission, invalidateAllSessions } from "@/lib/auth/session";
import { formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { userFormSchema, type UserFormInput } from "@/lib/validation/users";

function readUserForm(formData: FormData) {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : undefined;
  };
  return userFormSchema.safeParse({
    firstName: get("firstName"),
    lastName: get("lastName"),
    email: get("email"),
    role: get("role"),
    status: get("status") || undefined,
    className: get("className"),
    isExternal: get("isExternal") ?? "",
    providerId: get("providerId"),
    phone: get("phone"),
    password: get("password"),
  });
}

/** Statements für die rollenabhängigen Profile (Schüler- bzw. Betreuerprofil). */
function profileStatements(db: Database, userId: string, data: UserFormInput) {
  const student = schema.studentProfiles;
  const staff = schema.staffProfiles;
  if (data.role === "STUDENT") {
    const className = data.className ?? "";
    return [
      db.insert(student).values({ userId, className }).onConflictDoUpdate({ target: student.userId, set: { className } }),
      db.delete(staff).where(eq(staff.userId, userId)),
    ] as const;
  }
  if (data.role === "TEACHER") {
    const values = { isExternal: data.isExternal, providerId: data.isExternal ? (data.providerId ?? null) : null, phone: data.phone ?? null };
    return [
      db.insert(staff).values({ userId, ...values }).onConflictDoUpdate({ target: staff.userId, set: values }),
      db.delete(student).where(eq(student.userId, userId)),
    ] as const;
  }
  return [db.delete(student).where(eq(student.userId, userId)), db.delete(staff).where(eq(staff.userId, userId))] as const;
}

async function emailTaken(email: string, exceptUserId?: string): Promise<boolean> {
  const condition = exceptUserId
    ? and(eq(schema.users.email, email), ne(schema.users.id, exceptUserId))
    : eq(schema.users.email, email);
  const [row] = await getDb().select({ id: schema.users.id }).from(schema.users).where(condition).limit(1);
  return Boolean(row);
}

function isUniqueEmailError(error: unknown) {
  return String((error as Error)?.message ?? error).includes("UNIQUE constraint failed: users.email");
}

const EMAIL_TAKEN = "Diese E-Mail-Adresse wird bereits verwendet.";

function handleAuthError(error: unknown): ActionState {
  if (error instanceof AuthorizationError) return { message: error.message };
  throw error;
}

export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("users.manage");
  } catch (e) {
    return handleAuthError(e);
  }

  const parsed = readUserForm(formData);
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const data = parsed.data;

  // Ohne Passwort wird das Konto eingeladen und die Person setzt ihr Passwort selbst.
  const passwordHash = data.password ? await hashPassword(data.password) : null;

  if (await emailTaken(data.email)) return { errors: { email: EMAIL_TAKEN }, values: formValues(formData) };

  const db = getDb();
  const userId = crypto.randomUUID();
  try {
    await db.batch([
      db.insert(schema.users).values({
        id: userId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        role: data.role,
        status: passwordHash ? (data.status === "INVITED" ? "ACTIVE" : data.status) : "INVITED",
        passwordHash,
      }),
      ...profileStatements(db, userId, data),
    ]);
  } catch (error) {
    if (isUniqueEmailError(error)) return { errors: { email: EMAIL_TAKEN }, values: formValues(formData) };
    throw error;
  }

  await audit({
    actorId: actor.id,
    action: "user.create",
    entityType: "User",
    entityId: userId,
    metadata: { role: data.role, email: data.email },
  });

  if (!passwordHash) {
    const link = await createPasswordToken(userId, "INVITATION");
    await sendMail({
      to: data.email,
      subject: "Einladung zu ChoiceFTM",
      text: `Hallo ${data.firstName},\n\nfür dich wurde ein Konto bei ChoiceFTM angelegt. Über folgenden Link legst du dein Passwort fest (7 Tage gültig):\n\n${link}`,
    });
  }

  revalidatePath("/admin/benutzer");
  redirect(`/admin/benutzer/${userId}?angelegt=1`);
}

export async function updateUserAction(
  userId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("users.manage");
  } catch (e) {
    return handleAuthError(e);
  }

  const parsed = readUserForm(formData);
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const data = parsed.data;

  const db = getDb();
  const existing = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!existing) return { message: "Benutzer wurde nicht gefunden." };

  // Selbstschutz: Administratoren können sich nicht selbst aussperren.
  if (userId === actor.id && (data.role !== "ADMIN" || data.status !== "ACTIVE")) {
    return { message: "Du kannst deine eigene Rolle oder deinen eigenen Status nicht ändern.", values: formValues(formData) };
  }
  // Ein Konto ohne Passwort kann nicht aktiv sein, solange keines gesetzt ist.
  const status = !existing.passwordHash && !data.password && data.status === "ACTIVE" ? "INVITED" : data.status;

  if (await emailTaken(data.email, userId)) return { errors: { email: EMAIL_TAKEN }, values: formValues(formData) };

  try {
    await db.batch([
      db
        .update(schema.users)
        .set({
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          role: data.role,
          status,
          ...(data.password ? { passwordHash: await hashPassword(data.password) } : {}),
          ...(data.email !== existing.email ? { emailVerifiedAt: null } : {}),
        })
        .where(eq(schema.users.id, userId)),
      ...profileStatements(db, userId, data),
    ]);
  } catch (error) {
    if (isUniqueEmailError(error)) return { errors: { email: EMAIL_TAKEN }, values: formValues(formData) };
    throw error;
  }

  // Bei Rollen-, Status- oder Passwortänderung bestehende Sitzungen beenden.
  if (data.role !== existing.role || status !== "ACTIVE" || data.password) {
    await invalidateAllSessions(userId);
  }

  await audit({
    actorId: actor.id,
    action: "user.update",
    entityType: "User",
    entityId: userId,
    metadata: {
      changed: (["firstName", "lastName", "email", "role"] as const).filter((k) => existing[k] !== data[k]),
      statusFrom: existing.status,
      statusTo: status,
      passwordSet: Boolean(data.password),
    },
  });

  revalidatePath("/admin/benutzer");
  revalidatePath(`/admin/benutzer/${userId}`);
  return { ok: true, message: "Änderungen gespeichert.", values: formValues(formData) };
}

export async function setUserStatusAction(userId: string, active: boolean): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("users.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  if (userId === actor.id) return { message: "Du kannst dein eigenes Konto nicht deaktivieren." };

  const db = getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user) return { message: "Benutzer wurde nicht gefunden." };

  const status = active ? (user.passwordHash ? "ACTIVE" : "INVITED") : "INACTIVE";
  await db.update(schema.users).set({ status }).where(eq(schema.users.id, userId));
  if (!active) await invalidateAllSessions(userId);

  await audit({
    actorId: actor.id,
    action: active ? "user.activate" : "user.deactivate",
    entityType: "User",
    entityId: userId,
  });
  revalidatePath("/admin/benutzer");
  revalidatePath(`/admin/benutzer/${userId}`);
  return { ok: true, message: active ? "Konto wurde aktiviert." : "Konto wurde deaktiviert." };
}

/** Sendet einen Link zum Setzen/Zurücksetzen des Passworts und zeigt ihn dem Admin einmalig an. */
export async function sendPasswordLinkAction(userId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("users.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const user = await getDb().query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user) return { message: "Benutzer wurde nicht gefunden." };
  if (user.status === "INACTIVE") return { message: "Das Konto ist deaktiviert." };

  const type = user.passwordHash ? "PASSWORD_RESET" : "INVITATION";
  const link = await createPasswordToken(user.id, type);
  await sendMail({
    to: user.email,
    subject: type === "INVITATION" ? "Einladung zu ChoiceFTM" : "ChoiceFTM – Passwort zurücksetzen",
    text: `Hallo ${user.firstName},\n\nüber folgenden Link kannst du dein Passwort festlegen:\n\n${link}`,
  });
  await audit({ actorId: actor.id, action: "user.passwordLinkSent", entityType: "User", entityId: user.id });

  return {
    ok: true,
    message: `Link wurde an ${user.email} gesendet. Du kannst ihn auch direkt weitergeben:`,
    link,
  };
}
