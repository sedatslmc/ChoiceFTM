import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "./tokens";
import { hasPermission, type Permission } from "./permissions";

export const SESSION_COOKIE = "cftm_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 14; // 14 Tage
const SESSION_REFRESH_MS = 1000 * 60 * 60 * 24 * 7; // nach 7 Tagen verlängern

export type SessionUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
};

export async function createSession(userId: string): Promise<void> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const userAgent = (await headers()).get("user-agent")?.slice(0, 255) ?? null;

  await db.session.create({ data: { id: hashToken(token), userId, expiresAt, userAgent } });
  await setSessionCookie(token, expiresAt);
}

async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Liest und prüft die Sitzung der aktuellen Anfrage.
 * Pro Request nur einmal ausgeführt (React `cache`).
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: {
      user: {
        select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true },
      },
    },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() < Date.now() || session.user.status !== "ACTIVE") {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  // Gleitende Verlängerung. Cookies dürfen nur in Actions/Route Handlern gesetzt
  // werden; in Server Components wird nur die Datenbank aktualisiert.
  if (session.expiresAt.getTime() - Date.now() < SESSION_DURATION_MS - SESSION_REFRESH_MS) {
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await db.session.update({ where: { id: session.id }, data: { expiresAt } });
    await setSessionCookie(token, expiresAt).catch(() => undefined);
  }

  const { id, email, firstName, lastName, role } = session.user;
  return { id, email, firstName, lastName, role };
});

export async function invalidateCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: hashToken(token) } });
  store.delete(SESSION_COOKIE);
}

export async function invalidateAllSessions(userId: string, exceptCurrent = false): Promise<void> {
  const token = exceptCurrent ? (await cookies()).get(SESSION_COOKIE)?.value : undefined;
  await db.session.deleteMany({
    where: { userId, ...(token ? { id: { not: hashToken(token) } } : {}) },
  });
}

/** Für geschützte Seiten: leitet ohne gültige Sitzung zur Anmeldung um. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Für geschützte Seiten: prüft zusätzlich eine Berechtigung. */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasPermission(user.role, permission)) redirect("/dashboard?fehler=keine-berechtigung");
  return user;
}

export class AuthorizationError extends Error {
  constructor(message = "Keine Berechtigung für diese Aktion.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** Für Server Actions: wirft statt umzuleiten. */
export async function assertPermission(permission: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || !hasPermission(user.role, permission)) throw new AuthorizationError();
  return user;
}
