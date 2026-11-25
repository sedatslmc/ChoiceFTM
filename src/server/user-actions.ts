"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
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

/** Profil-Daten passend zur Rolle schreiben (Schüler- bzw. Betreuerprofil). */
async function upsertProfiles(tx: Prisma.TransactionClient, userId: string, data: UserFormInput) {
  if (data.role === "STUDENT") {
    await tx.studentProfile.upsert({
      where: { userId },
      create: { userId, className: data.className ?? "" },
      update: { className: data.className ?? "" },
    });
    await tx.staffProfile.deleteMany({ where: { userId } });
  } else if (data.role === "TEACHER") {
    const staff = { isExternal: data.isExternal, providerId: data.providerId ?? null, phone: data.phone ?? null };
    await tx.staffProfile.upsert({ where: { userId }, create: { userId, ...staff }, update: staff });
    await tx.studentProfile.deleteMany({ where: { userId } });
  } else {
    await tx.studentProfile.deleteMany({ where: { userId } });
    await tx.staffProfile.deleteMany({ where: { userId } });
  }
}

function isUniqueEmailError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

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

  let userId: string;
  try {
    userId = await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          role: data.role,
          status: passwordHash ? (data.status === "INVITED" ? "ACTIVE" : data.status) : "INVITED",
          passwordHash,
        },
      });
      await upsertProfiles(tx, user.id, data);
      return user.id;
    });
  } catch (error) {
    if (isUniqueEmailError(error)) return { errors: { email: "Diese E-Mail-Adresse wird bereits verwendet." }, values: formValues(formData) };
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

  const existing = await db.user.findUnique({ where: { id: userId } });
  if (!existing) return { message: "Benutzer wurde nicht gefunden." };

  // Selbstschutz: Administratoren können sich nicht selbst aussperren.
  if (userId === actor.id && (data.role !== "ADMIN" || data.status !== "ACTIVE")) {
    return { message: "Du kannst deine eigene Rolle oder deinen eigenen Status nicht ändern.", values: formValues(formData) };
  }
  // Ein Konto ohne Passwort kann nicht aktiv sein, solange keines gesetzt ist.
  const status = !existing.passwordHash && !data.password && data.status === "ACTIVE" ? "INVITED" : data.status;

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          role: data.role,
          status,
          ...(data.password ? { passwordHash: await hashPassword(data.password) } : {}),
          ...(data.email !== existing.email ? { emailVerifiedAt: null } : {}),
        },
      });
      await upsertProfiles(tx, userId, data);
    });
  } catch (error) {
    if (isUniqueEmailError(error)) return { errors: { email: "Diese E-Mail-Adresse wird bereits verwendet." }, values: formValues(formData) };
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

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return { message: "Benutzer wurde nicht gefunden." };

  const status = active ? (user.passwordHash ? "ACTIVE" : "INVITED") : "INACTIVE";
  await db.user.update({ where: { id: userId }, data: { status } });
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
  const user = await db.user.findUnique({ where: { id: userId } });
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
