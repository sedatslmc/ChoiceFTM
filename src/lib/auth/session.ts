import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";
import type { Role, User } from "@/db/schema";
import { signLogin, verifyLogin } from "./cookie";

/**
 * Login ohne eigene Sitzungstabelle: Das Cookie enthält Benutzer-ID und Ablaufzeit,
 * signiert mit dem geheimen `login_key` des Benutzers (HMAC-SHA256). Wird der
 * Schlüssel erneuert (Abmelden überall, Passwortänderung, Deaktivierung), sind
 * alle alten Cookies sofort ungültig.
 */
export const LOGIN_COOKIE = "cftm_login";
const LOGIN_DURATION_MS = 1000 * 60 * 60 * 24 * 14; // 14 Tage

export type SessionUser = Pick<User, "id" | "email" | "firstName" | "lastName" | "role" | "className">;

export async function startLogin(user: Pick<User, "id" | "loginKey">): Promise<void> {
  const expires = Date.now() + LOGIN_DURATION_MS;
  (await cookies()).set(LOGIN_COOKIE, await signLogin(user.id, expires, user.loginKey), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
}

export async function endLogin(): Promise<void> {
  (await cookies()).delete(LOGIN_COOKIE);
}

/** Aktueller Benutzer der Anfrage (einmal pro Request geprüft). */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const value = (await cookies()).get(LOGIN_COOKIE)?.value;
  if (!value) return null;
  const userId = value.split(".")[0];
  if (!userId) return null;
  await ensureSchema();
  const user = await getDb().query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user || !user.active || !user.emailVerified || !(await verifyLogin(value, user.loginKey))) return null;
  const { id, email, firstName, lastName, role, className } = user;
  return { id, email, firstName, lastName, role, className };
});

/** Für Seiten: ohne Login zur Anmeldung, mit falscher Rolle zum Dashboard. */
export async function requireUser(...roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}

export class AuthorizationError extends Error {
  constructor(message = "Keine Berechtigung für diese Aktion.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** Für Server Actions und API-Routen: wirft statt umzuleiten. */
export async function assertUser(...roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || (roles.length && !roles.includes(user.role))) throw new AuthorizationError();
  return user;
}
