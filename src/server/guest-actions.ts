"use server";

import { redirect } from "next/navigation";
import { getDemoDb } from "@/db";
import { AuthorizationError, getRealUser, startGuestLogin } from "@/lib/auth/session";
import {
  createGuestStudent,
  ensureLiveSession,
  guestStatus,
  guestTeacher,
  isOpen,
  OPEN_HOURS,
  seedIfStale,
  seedWorld,
  setOpen,
  type GuestStatus,
} from "./guest/world";

/**
 * Gastzugang für Zuschauer einer Präsentation (QR-Code).
 * Gäste arbeiten nur in der Testdatenbank DEMO_DB, nie in den echten Daten.
 */

export type EnterResult = { ok: false; message: string };

/** Zuschauer steigt ohne Anmeldung als Lehrperson oder Schüler ein. */
export async function enterGuestAction(role: "TEACHER" | "STUDENT"): Promise<EnterResult> {
  let d1: D1Database;
  try {
    d1 = getDemoDb().d1;
  } catch {
    return { ok: false, message: "Die Testumgebung ist noch nicht eingerichtet." };
  }
  if (!(await isOpen(d1))) return { ok: false, message: "Der Gastzugang ist gerade geschlossen." };
  await ensureLiveSession(d1);
  const user = role === "TEACHER" ? await guestTeacher(d1) : await createGuestStudent(d1);
  if (!user) return { ok: false, message: "Die Testumgebung wird gerade neu aufgesetzt. Bitte gleich nochmal versuchen." };
  await startGuestLogin(user);
  redirect("/dashboard");
}

// Für den Vortragenden (Administrator, Tools rechts) ─────────────────────────

async function demoForAdmin() {
  const admin = await getRealUser();
  if (!admin || admin.role !== "ADMIN") throw new AuthorizationError();
  return getDemoDb().d1;
}

export type GuestPanelState = ({ ok: true } & GuestStatus) | { ok: false; message: string };

async function safely(fn: (d1: D1Database) => Promise<void>): Promise<GuestPanelState> {
  let d1: D1Database;
  try {
    d1 = await demoForAdmin();
  } catch (error) {
    if (error instanceof AuthorizationError) throw error;
    return { ok: false, message: "Die Testumgebung (DEMO_DB) ist noch nicht eingerichtet." };
  }
  await fn(d1);
  return { ok: true, ...(await guestStatus(d1)) };
}

/** QR-Code einblenden: Testschule bei Bedarf frisch aufsetzen und Gastzugang für einige Stunden öffnen. */
export async function openGuestAccessAction(): Promise<GuestPanelState> {
  return safely(async (d1) => {
    await seedIfStale(d1);
    await setOpen(d1, Date.now() + OPEN_HOURS * 3600_000);
  });
}

export async function closeGuestAccessAction(): Promise<GuestPanelState> {
  return safely((d1) => setOpen(d1, null));
}

/** Testschule auf Anfang zurücksetzen (alle Gäste und ihre Änderungen verschwinden). */
export async function resetGuestWorldAction(): Promise<GuestPanelState> {
  return safely((d1) => seedWorld(d1));
}

export async function guestStatusAction(): Promise<GuestPanelState> {
  return safely(async () => {});
}
