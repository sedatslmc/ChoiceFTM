import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureSchema } from "@/db/migrate";
import type { Role, User } from "@/db/schema";
import { GUEST_COOKIE, GUEST_MAX_AGE_S } from "@/lib/guest-cookie";
import { signLogin, verifyLogin } from "./cookie";

/**
 * Login ohne eigene Sitzungstabelle: Das Cookie enthält Benutzer-ID und Ablaufzeit,
 * signiert mit dem geheimen `login_key` des Benutzers (HMAC-SHA256). Wird der
 * Schlüssel erneuert (Abmelden überall, Passwortänderung, Deaktivierung), sind
 * alle alten Cookies sofort ungültig.
 */
export const LOGIN_COOKIE = "cftm_login";
const LOGIN_DURATION_MS = 1000 * 60 * 60 * 24 * 14; // 14 Tage

export type SessionUser = Pick<User, "id" | "email" | "firstName" | "lastName" | "role" | "className" | "tutorialDoneAt">;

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

/**
 * Gastzugang: meldet ein Konto der Testumgebung an. Das echte Login-Cookie
 * (falls vorhanden, z. B. beim Vortragenden) bleibt erhalten und gilt wieder,
 * sobald der Gastzugang beendet wird.
 */
export async function startGuestLogin(user: Pick<User, "id" | "loginKey">): Promise<void> {
  const expires = Date.now() + GUEST_MAX_AGE_S * 1000;
  (await cookies()).set(GUEST_COOKIE, await signLogin(user.id, expires, user.loginKey), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expires),
  });
}

/** Ist diese Anfrage im Gastzugang (Testumgebung)? */
export async function isGuest(): Promise<boolean> {
  return (await cookies()).has(GUEST_COOKIE);
}

export async function endLogin(): Promise<void> {
  const jar = await cookies();
  if (jar.has(GUEST_COOKIE)) {
    // Abmelden im Gastzugang beendet nur den Gastzugang.
    jar.delete(GUEST_COOKIE);
    return;
  }
  jar.delete(LOGIN_COOKIE);
  jar.delete(VIEW_AS_COOKIE);
  jar.delete(CLOCK_COOKIE);
}

/** Angemeldeter Benutzer laut Login-Cookie (ohne Präsentationsmodus). */
export const getRealUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  // Im Gastzugang zählt nur das Gast-Login (gegen die Testdatenbank geprüft).
  const value = jar.has(GUEST_COOKIE) ? jar.get(GUEST_COOKIE)?.value : jar.get(LOGIN_COOKIE)?.value;
  if (!value) return null;
  const userId = value.split(".")[0];
  if (!userId) return null;
  await ensureSchema();
  const user = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user || !user.active || !(await verifyLogin(value, user.loginKey))) return null;
  return pick(user);
});

function pick(user: User): SessionUser {
  const { id, email, firstName, lastName, role, className, tutorialDoneAt } = user;
  return { id, email, firstName, lastName, role, className, tutorialDoneAt };
}

/**
 * Präsentationsmodus (nur Administratoren): Ansicht als andere Person und
 * verstellte Demo-Uhr. Beides liegt in Cookies dieses Browsers und gilt nur,
 * solange das Login-Cookie einem aktiven Administrator gehört.
 */
export const PRESENTER_COOKIE = "cftm_presenter";
export const VIEW_AS_COOKIE = "cftm_view_as";
export const CLOCK_COOKIE = "cftm_clock";

export type Presenter = { admin: SessionUser; viewAsId: string | null; clockOffset: number };

export const getPresenter = cache(async (): Promise<Presenter | null> => {
  const admin = await getRealUser();
  if (!admin || admin.role !== "ADMIN") return null;
  const jar = await cookies();
  if (jar.get(PRESENTER_COOKIE)?.value === "off") return null;
  const viewAsId = jar.get(VIEW_AS_COOKIE)?.value || null;
  const clockOffset = Number(jar.get(CLOCK_COOKIE)?.value);
  return { admin, viewAsId: viewAsId === admin.id ? null : viewAsId, clockOffset: Number.isFinite(clockOffset) ? clockOffset : 0 };
});

/** Ist der Präsentationsmodus für diesen Administrator ausgeschaltet? */
export async function presenterHidden(): Promise<boolean> {
  return (await cookies()).get(PRESENTER_COOKIE)?.value === "off";
}

/** Aktueller Benutzer der Anfrage (einmal pro Request geprüft); im Präsentationsmodus die gewählte Person. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const real = await getRealUser();
  if (!real || real.role !== "ADMIN") return real;
  const presenter = await getPresenter();
  if (!presenter?.viewAsId) return real;
  const target = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, presenter.viewAsId) });
  return target && target.active ? pick(target) : real;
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
