"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AuthorizationError, CLOCK_COOKIE, getRealUser, PRESENTER_COOKIE, VIEW_AS_COOKIE } from "@/lib/auth/session";

/** Präsentationsmodus: nur der tatsächlich angemeldete Administrator darf ihn bedienen. */
async function assertRealAdmin() {
  const admin = await getRealUser();
  if (!admin || admin.role !== "ADMIN") throw new AuthorizationError();
  return admin;
}

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 12 } as const;

/** Personen für „Ansicht wechseln“ (erst beim Aufklappen geladen, damit nicht jede Seite die ganze Liste mitschickt). */
export async function presenterPeopleAction() {
  await assertRealAdmin();
  return (await getDb())
    .select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      role: schema.users.role,
      className: schema.users.className,
    })
    .from(schema.users)
    .where(and(eq(schema.users.active, true), inArray(schema.users.role, ["TEACHER", "STUDENT"])))
    .orderBy(asc(schema.users.lastName), asc(schema.users.firstName));
}

/** Ansicht wechseln: null = wieder als man selbst (Administrator). */
export async function viewAsAction(userId: string | null): Promise<{ ok: boolean; message?: string }> {
  const admin = await assertRealAdmin();
  const jar = await cookies();
  if (!userId || userId === admin.id) {
    jar.delete(VIEW_AS_COOKIE);
  } else {
    const target = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, userId) });
    if (!target || !target.active) return { ok: false, message: "Diese Person ist nicht (mehr) aktiv." };
    jar.set(VIEW_AS_COOKIE, target.id, COOKIE);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Demo-Uhr stellen: Zielzeitpunkt (ms, UTC) oder null für Echtzeit. Die Uhr läuft ab dort weiter.
 * Beim Vorspulen gelten die übersprungenen Termine als gehalten; das wird nur berechnet
 * (siehe simulationWindow in src/lib/clock.ts) und schreibt nichts in die Datenbank.
 */
export async function setClockAction(target: number | null): Promise<void> {
  await assertRealAdmin();
  const jar = await cookies();
  const offset = target === null || !Number.isFinite(target) ? 0 : Math.round(target - Date.now());
  if (Math.abs(offset) < 30_000) jar.delete(CLOCK_COOKIE);
  else jar.set(CLOCK_COOKIE, String(offset), COOKIE);
  revalidatePath("/", "layout");
}

/** Präsentationsmodus ein- oder ausschalten (ausgeschaltet: keine Leiste, echte Ansicht und Zeit). */
export async function setPresenterAction(on: boolean): Promise<void> {
  await assertRealAdmin();
  const jar = await cookies();
  if (on) jar.delete(PRESENTER_COOKIE);
  else {
    jar.set(PRESENTER_COOKIE, "off", { ...COOKIE, maxAge: 60 * 60 * 24 * 365 });
    jar.delete(VIEW_AS_COOKIE);
    jar.delete(CLOCK_COOKIE);
  }
  revalidatePath("/", "layout");
}
