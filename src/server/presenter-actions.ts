"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { AuthorizationError, CLOCK_COOKIE, getRealUser, PRESENTER_COOKIE, VIEW_AS_COOKIE } from "@/lib/auth/session";

/** Präsentationsmodus: nur der tatsächlich angemeldete Administrator darf ihn bedienen. */
async function assertRealAdmin() {
  const admin = await getRealUser();
  if (!admin || admin.role !== "ADMIN") throw new AuthorizationError();
  return admin;
}

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 12 } as const;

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

/** Demo-Uhr stellen: Zielzeitpunkt (ms, UTC) oder null für Echtzeit. Die Uhr läuft ab dort weiter. */
export async function setClockAction(target: number | null): Promise<void> {
  await assertRealAdmin();
  const jar = await cookies();
  const real = Date.now();
  const previousOffset = Number(jar.get(CLOCK_COOKIE)?.value);
  const before = real + (Number.isFinite(previousOffset) ? previousOffset : 0);
  let after = real;
  if (target === null || !Number.isFinite(target)) jar.delete(CLOCK_COOKIE);
  else {
    const offset = Math.round(target - real);
    if (Math.abs(offset) < 30_000) jar.delete(CLOCK_COOKIE);
    else {
      jar.set(CLOCK_COOKIE, String(offset), COOKIE);
      after = target;
    }
  }
  await simulateAttendance(before, after, after === real);
  revalidatePath("/", "layout");
}

/** Anteil der Schüler, die in der Simulation als anwesend gelten (in Prozent). */
const SIMULATED_PRESENT_PERCENT = 92;

/**
 * Anwesenheit beim Verstellen der Demo-Uhr: Vorspulen erfasst für alle Termine, die
 * dabei zu Ende gegangen sind und noch keine Anwesenheit haben, eine simulierte
 * Anwesenheit (die meisten anwesend, einzelne abwesend), damit niemand sie im
 * Nachhinein eintragen muss. Zurückdrehen entfernt die simulierte Anwesenheit der
 * Termine, die dann wieder in der Zukunft liegen; zurück zur Echtzeit entfernt alle.
 * Echt erfasste Anwesenheit wird nie verändert, und simulierte ist nur mit
 * verstellter Demo-Uhr sichtbar (siehe attendanceVisible in src/lib/clock.ts).
 */
async function simulateAttendance(before: number, after: number, realTime: boolean) {
  const db = await getDb();
  const ends = sql`${schema.sessions.startsAt} + ${schema.sessions.durationMinutes} * 60000`;
  // Reste abgelaufener Demo-Sitzungen (Cookie gilt höchstens 12 Stunden) mit entfernen.
  const stale = sql`${schema.attendances.recordedAt} < ${Date.now() - 13 * 60 * 60 * 1000} AND ${schema.attendances.simulated} = 1`;
  if (realTime) {
    await db.delete(schema.attendances).where(eq(schema.attendances.simulated, true));
    return;
  }
  await db.delete(schema.attendances).where(
    sql`(${stale}) OR (${schema.attendances.simulated} = 1 AND ${schema.attendances.sessionId} IN (
      SELECT ${schema.sessions.id} FROM ${schema.sessions} WHERE ${ends} > ${after}))`,
  );
  if (after <= before) return;
  // recorded_at = Zeitpunkt der Simulation (echte Zeit), damit alte Reste erkennbar bleiben.
  await db.run(sql`
    INSERT OR IGNORE INTO attendances (session_id, student_id, present, recorded_at, simulated)
    SELECT s.id, e.student_id, CASE WHEN abs(random()) % 100 < ${SIMULATED_PRESENT_PERCENT} THEN 1 ELSE 0 END, ${Date.now()}, 1
    FROM sessions s
    JOIN enrollments e ON e.module_id = s.module_id
    JOIN users u ON u.id = e.student_id AND u.active = 1
    WHERE s.starts_at + s.duration_minutes * 60000 > ${before}
      AND s.starts_at + s.duration_minutes * 60000 <= ${after}
      AND NOT EXISTS (SELECT 1 FROM attendances r WHERE r.session_id = s.id AND r.simulated = 0)`);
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
