"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { MODULE_KINDS, SCHEDULES, type Schedule, type SchoolYear } from "@/db/schema";
import { semesterBounds, semesterDates, weekdayOf } from "@/lib/school-calendar";
import { isIconName } from "@/lib/icons";
import { canManageModule } from "@/lib/auth/permissions";
import { assertUser, AuthorizationError, isGuest, type SessionUser } from "@/lib/auth/session";
import { PLACE_LABELS } from "@/lib/locations";
import { GRADES, gradeAllowed, gradesLabel, serializeGrades } from "@/lib/classes";
import { getActiveYear, moduleHasAttendance, studentClashes, studentLimitBlocks } from "@/lib/data";
import { canEnroll, checkSeat, defaultRegistrationWindow, minutesBetween, parseDates, planSessions, semester2Start, UNDO_ENROLL_MINUTES, undoEnrollDeadline } from "@/lib/rules";
import { addDays, utcToZoned, zonedToUtc } from "@/lib/time";
import { formatDate, formatDateTime, formatDayShort, formatTimeRange } from "@/lib/utils";
import { sendMails } from "@/lib/mail";
import { daySchema, formValues, intSchema, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { getNow, schoolToday } from "@/lib/clock";

const text = (max: number) => z.string().trim().max(max, `Höchstens ${max} Zeichen.`);
const optionalText = (max: number) => text(max).optional().transform((v) => v || null);
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, "Bitte eine Uhrzeit angeben.");
/** <input type="datetime-local"> in Schulzeit → Zeitpunkt (ms), leer → null */
/** Pflichtfeld Datum + Uhrzeit (datetime-local, Ortszeit) → Zeitpunkt in ms. */
const requiredDateTime = (message: string) =>
  z
    .string({ message })
    .transform((v, ctx) => {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) {
        ctx.addIssue({ code: "custom", message });
        return z.NEVER;
      }
      return zonedToUtc(v.slice(0, 10), v.slice(11)).getTime();
    });

const moduleSchema = z
  .object({
    title: text(120).min(1, "Titel ist erforderlich."),
    category: z.string({ message: "Bitte eine Kategorie wählen." }).trim().min(1, "Bitte eine Kategorie wählen.").max(40).default("SONSTIGES"),
    /** Leer = automatisch (passend zum Titel bzw. Icon der Kategorie) */
    icon: z
      .string()
      .optional()
      .transform((v) => (isIconName(v) ? v : null)),
    description: text(4000).default(""),
    partner: optionalText(120),
    contact: optionalText(200),
    /** Fertiger Text aus der Ortsauswahl (src/lib/locations.ts), z. B. „HTL Dornbirn – 102, 116a“ */
    location: text(400).default(""),
    startDate: daySchema("Beginn"),
    endDate: daySchema("Ende"),
    schedule: z.enum(SCHEDULES),
    kind: z.enum(MODULE_KINDS, { message: "Bitte Soziales oder Fachspezifisch wählen." }),
    minParticipants: intSchema("Mindestteilnehmer", 1, 500),
    maxParticipants: intSchema("Höchstteilnehmer", 1, 500),
    cost: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (!v?.trim()) return null;
        const n = Number(v.replace(",", "."));
        if (!Number.isFinite(n) || n < 0 || n > 10000) {
          ctx.addIssue({ code: "custom", message: "Bitte einen Betrag in Euro angeben." });
          return z.NEVER;
        }
        return Math.round(n * 100);
      }),
    registrationStart: requiredDateTime("Bitte angeben, ab wann die Anmeldung offen ist."),
    registrationEnd: requiredDateTime("Bitte angeben, bis wann die Anmeldung offen ist."),
    /** Verantwortliche Lehrpersonen als "id1,id2" (verstecktes Feld der Mehrfachauswahl) */
    teacherIds: z
      .string()
      .optional()
      .transform((v) => [...new Set((v ?? "").split(",").map((s) => s.trim()).filter(Boolean))]),
    /** Klassenstufen als "3,4,5" (verstecktes Feld im Formular); fehlt es, gilt das Modul für alle. */
    grades: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (v === undefined) return null;
        if (!v.split(",").some((g) => GRADES.includes(Number(g) as (typeof GRADES)[number]))) {
          ctx.addIssue({ code: "custom", message: "Bitte mindestens eine Klassenstufe wählen." });
          return z.NEVER;
        }
        return serializeGrades(v);
      }),
  })
  .refine((d) => d.endDate >= d.startDate, { path: ["endDate"], message: "Das Ende darf nicht vor dem Beginn liegen." })
  .refine((d) => d.maxParticipants >= d.minParticipants, {
    path: ["maxParticipants"],
    message: "Höchstens muss mindestens so groß sein wie Mindestens.",
  })
  .refine((d) => d.registrationEnd > d.registrationStart, {
    path: ["registrationEnd"],
    message: "Das Ende der Anmeldung muss nach dem Beginn liegen.",
  });

/** Von-bis-Uhrzeit eines Termins → Beginn und Dauer in Minuten. */
const timeRangeShape = { time: timeSchema, endTime: timeSchema };
function withDuration<T extends { time: string; endTime: string }>(schema: z.ZodType<T>) {
  return schema
    .refine((d) => minutesBetween(d.time, d.endTime) >= 5, { path: ["endTime"], message: "„Bis“ muss nach „Von“ liegen." })
    .transform((d) => ({ ...d, durationMinutes: minutesBetween(d.time, d.endTime) }));
}

const planSchema = withDuration(z.object({ ...timeRangeShape, dates: z.string().optional() }));

async function loadManagedModule(user: SessionUser, moduleId: string) {
  const db = await getDb();
  const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId) });
  if (!mod) throw new AuthorizationError();
  const co = await db.select({ id: schema.moduleTeachers.userId }).from(schema.moduleTeachers).where(eq(schema.moduleTeachers.moduleId, mod.id));
  const withTeachers = { ...mod, coTeacherIds: co.map((c) => c.id) };
  if (!canManageModule(user, withTeachers)) throw new AuthorizationError();
  return withTeachers;
}

/** Gibt es die Kategorie (noch)? Die Administration pflegt die Liste unter /kategorien. */
async function categoryExists(key: string): Promise<boolean> {
  return Boolean(await (await getDb()).query.categories.findFirst({ where: eq(schema.categories.key, key) }));
}
const UNKNOWN_CATEGORY = { category: "Diese Kategorie gibt es nicht mehr. Bitte eine andere wählen." };

/**
 * Verantwortliche Lehrpersonen aus der Mehrfachauswahl: nur aktive Lehrpersonen bzw. Admins.
 * Eine Lehrperson bleibt immer selbst dabei (sonst könnte sie ihr Modul nicht mehr verwalten).
 * Hauptverantwortlich (`modules.teacher_id`) bleibt die bisherige, sonst die zuerst gewählte.
 */
async function resolveTeachers(user: SessionUser, chosen: string[], current?: string): Promise<{ teacherId: string; coTeacherIds: string[] } | null> {
  const wanted = user.role === "TEACHER" && !chosen.includes(user.id) ? [user.id, ...chosen] : chosen;
  if (!wanted.length) return null;
  const valid = new Set(
    (await (await getDb()).select({ id: schema.users.id, role: schema.users.role, active: schema.users.active }).from(schema.users).where(inArray(schema.users.id, wanted)))
      .filter((t) => t.role !== "STUDENT" && t.active)
      .map((t) => t.id),
  );
  const ids = wanted.filter((id) => valid.has(id));
  if (!ids.length) return null;
  const teacherId = current && ids.includes(current) ? current : user.role === "TEACHER" && !current ? user.id : ids[0]!;
  return { teacherId, coTeacherIds: ids.filter((id) => id !== teacherId) };
}
/** In der HTL Dornbirn braucht es einen Raum, unter „Sonstiges“ einen eingetippten Ort. */
function locationError(location: string): string | null {
  if (location === PLACE_LABELS.HTL) return "Bitte mindestens einen Raum der HTL Dornbirn wählen.";
  if (!location) return "Bitte den Ort eingeben.";
  return null;
}
const NO_TEACHER = { teacherIds: "Bitte mindestens eine Lehrperson wählen." };

/** Anweisungen, die die weiteren Lehrpersonen eines Moduls neu setzen. */
async function coTeacherStatements(moduleId: string, coTeacherIds: string[]) {
  const db = await getDb();
  return [
    db.delete(schema.moduleTeachers).where(eq(schema.moduleTeachers.moduleId, moduleId)),
    ...(coTeacherIds.length ? [db.insert(schema.moduleTeachers).values(coTeacherIds.map((userId) => ({ moduleId, userId })))] : []),
  ];
}

/**
 * Termine eines neuen Moduls aus der Planung im Formular:
 *  - SEMESTER (Standard): jede Woche am gewählten Wochentag bis Semesterende (oder bis „Bis“),
 *    ohne Ferien, Feiertage und schulfreie Tage, ab heute.
 *  - TERMINE: einzelne Daten (z. B. Erste-Hilfe-Wochenende).
 * Ohne Feld `plan` gelten wie früher Beginn, Ende und Rhythmus.
 */
async function plannedDays(
  raw: Record<string, FormDataEntryValue>,
  year: SchoolYear,
): Promise<{ days: string[]; startDate: string; endDate: string; schedule: Schedule } | { errors: Record<string, string> } | null> {
  if (raw.plan === "SEMESTER") {
    const semester = raw.semester === "2" ? 2 : 1;
    const weekday = Number(raw.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 5) return { errors: { weekday: "Bitte einen Wochentag wählen." } };
    const bounds = semesterBounds(year, semester);
    const until = String(raw.until ?? "");
    if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { errors: { until: "Bitte ein gültiges Datum angeben." } };
    if (until && (until < bounds.from || until > bounds.to))
      return { errors: { until: `„Bis“ muss im ${semester}. Semester liegen (${formatDate(bounds.from)} – ${formatDate(bounds.to)}).` } };
    const { dates } = semesterDates(until ? { ...bounds, to: until } : bounds, weekday, year.freeDays, await schoolToday());
    if (!dates.length) return { errors: { weekday: "In diesem Semester gibt es an diesem Wochentag keinen Termin mehr." } };
    return { days: dates, startDate: dates[0]!, endDate: dates.at(-1)!, schedule: "WEEKLY" };
  }
  if (raw.plan === "TERMINE") {
    const { dates, invalid } = parseDates(String(raw.dates ?? ""));
    if (invalid.length || !dates.length)
      return { errors: { dates: invalid.length ? `Ungültige Daten: ${invalid.join(", ")}` : "Bitte mindestens ein Datum angeben." } };
    const days = [...new Set(dates)].sort();
    return { days, startDate: days[0]!, endDate: days.at(-1)!, schedule: days.length === 1 ? "ONCE" : "CUSTOM" };
  }
  return null;
}

export async function createModuleAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const raw: Record<string, FormDataEntryValue> = Object.fromEntries(formData);
  const activeYear = await getActiveYear();
  if (!activeYear) return { message: "Bitte zuerst ein Schuljahr anlegen.", values: formValues(formData) };
  const planned = await plannedDays(raw, activeYear);
  if (planned && "errors" in planned) return { errors: planned.errors, values: formValues(formData) };
  if (planned) Object.assign(raw, { startDate: planned.startDate, endDate: planned.endDate, schedule: planned.schedule });
  const parsed = moduleSchema.safeParse(raw);
  const plan = planSchema.safeParse(raw);
  if (!parsed.success || !plan.success)
    return {
      errors: { ...(parsed.error ? toFieldErrors(parsed.error) : {}), ...(plan.error ? toFieldErrors(plan.error) : {}) },
      values: formValues(formData),
    };
  const { teacherIds, cost, ...data } = parsed.data;
  const where = locationError(data.location);
  if (where) return { errors: { location: where }, values: formValues(formData) };
  if (!(await categoryExists(data.category))) return { errors: UNKNOWN_CATEGORY, values: formValues(formData) };
  const teachers = await resolveTeachers(user, teacherIds);
  if (!teachers) return { errors: NO_TEACHER, values: formValues(formData) };
  const { teacherId, coTeacherIds } = teachers;

  const { dates, invalid } = parseDates(plan.data.dates ?? "");
  if (!planned && data.schedule === "CUSTOM" && (invalid.length || !dates.length))
    return {
      errors: { dates: invalid.length ? `Ungültige Daten: ${invalid.join(", ")}` : "Bitte mindestens ein Datum angeben." },
      values: formValues(formData),
    };
  const starts = planned ? planned.days.map((d) => zonedToUtc(d, plan.data.time)) : planSessions({ ...data, ...plan.data, dates });

  const year = activeYear;
  const db = await getDb();
  const id = crypto.randomUUID();
  const sessionRows = starts.map((d) => ({ moduleId: id, startsAt: d, durationMinutes: plan.data.durationMinutes }));
  await db.batch([
    db.insert(schema.modules).values({ ...data, id, costCents: cost, teacherId, schoolYearId: year.id, number: NEXT_NUMBER }),
    ...(await coTeacherStatements(id, coTeacherIds)),
    // 4 Parameter pro Termin → Pakete zu 20 bleiben unter der D1-Grenze von 100
    ...chunk(sessionRows, 20).map((rows) => db.insert(schema.sessions).values(rows)),
  ] as [never, ...never[]]);
  revalidatePath("/", "layout");
  // Lehrpersonen kommen direkt zurück zu „Meine Module“, Admins tragen danach meist Schüler ein.
  if (user.role === "TEACHER") redirect(`/module?angelegt=${starts.length}`);
  redirect(`/module/${id}?angelegt=1`);
}

/**
 * Nächste Modulnummer, in derselben Anweisung wie das Einfügen ermittelt: Legen zwei
 * Lehrpersonen gleichzeitig ein Modul an, bekommen sie trotzdem verschiedene Nummern.
 */
const NEXT_NUMBER = sql<number>`(SELECT coalesce(max(number), 0) + 1 FROM modules)`;

function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export async function updateModuleAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const mod = await loadManagedModule(user, String(formData.get("id")));
  const parsed = moduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const { teacherIds, cost, ...data } = parsed.data;
  const where = locationError(data.location);
  if (where) return { errors: { location: where }, values: formValues(formData) };
  if (data.category !== mod.category && !(await categoryExists(data.category))) return { errors: UNKNOWN_CATEGORY, values: formValues(formData) };
  const teachers = await resolveTeachers(user, teacherIds, mod.teacherId);
  if (!teachers) return { errors: NO_TEACHER, values: formValues(formData) };
  const { teacherId, coTeacherIds } = teachers;
  const db = await getDb();
  await db.batch([
    db.update(schema.modules).set({ ...data, costCents: cost, teacherId, coTeacherId: null }).where(eq(schema.modules.id, mod.id)),
    ...(await coTeacherStatements(mod.id, coTeacherIds)),
  ] as [never, ...never[]]);
  revalidatePath("/", "layout");
  redirect(`/module/${mod.id}?gespeichert=1`);
}

export async function deleteModuleAction(moduleId: string): Promise<EnrollResult> {
  const user = await assertUser("ADMIN", "TEACHER");
  if (await isGuest()) return GUEST_NO_DELETE;
  const mod = await loadManagedModule(user, moduleId);
  // Löschschutz: Erfasste Anwesenheiten sind die Stunden der Schüler (und ihre Zertifikate).
  // Ein Modul mit erfasster Anwesenheit kann daher nicht gelöscht werden.
  if (await moduleHasAttendance(mod.id))
    return {
      ok: false,
      message: "Für dieses Modul wurde schon Anwesenheit erfasst. Damit die Stunden der Schüler erhalten bleiben, kann es nicht gelöscht werden. Lösche stattdessen die kommenden Termine.",
    };
  const upcoming = await (await getDb())
    .select({ startsAt: schema.sessions.startsAt, durationMinutes: schema.sessions.durationMinutes })
    .from(schema.sessions)
    .where(and(eq(schema.sessions.moduleId, mod.id), gt(schema.sessions.startsAt, new Date())));
  const recipients = upcoming.length ? await enrolledRecipients(mod.id) : [];
  // Termine und Anmeldungen werden per ON DELETE CASCADE mitgelöscht.
  await (await getDb()).delete(schema.modules).where(eq(schema.modules.id, mod.id));
  await sendMails(
    recipients.map((r) => ({
      to: r.email,
      subject: `Abgesagt: ${mod.title}`,
      text: `Hallo ${r.firstName},\n\ndas Wahlmodul „${mod.title}“ findet nicht statt und wurde entfernt. Deine Anmeldung ist damit aufgehoben.\n\nBitte wähle in ChoiceFTM bei Bedarf ein anderes Modul.`,
    })),
  );
  revalidatePath("/", "layout");
  redirect("/module?geloescht=1");
}

/** Im Gastzugang teilen sich alle Zuschauer die Testumgebung: Löschen ist dort gesperrt. */
const GUEST_NO_DELETE: EnrollResult = { ok: false, message: "Im Gastzugang kann nichts gelöscht werden, damit alle Zuschauer dieselben Module sehen." };

// Termine ─────────────────────────────────────────────────────────────────────

export async function addSessionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const mod = await loadManagedModule(user, String(formData.get("moduleId")));
  const parsed = withDuration(z.object({ day: daySchema("Datum"), ...timeRangeShape })).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  await (await getDb())
    .insert(schema.sessions)
    .values({ moduleId: mod.id, startsAt: zonedToUtc(parsed.data.day, parsed.data.time), durationMinutes: parsed.data.durationMinutes });
  revalidatePath(`/module/${mod.id}`);
  return { ok: true, message: "Termin hinzugefügt." };
}

export async function deleteSessionAction(sessionId: string): Promise<EnrollResult | void> {
  const user = await assertUser("ADMIN", "TEACHER");
  if (await isGuest()) return GUEST_NO_DELETE;
  const session = await (await getDb()).query.sessions.findFirst({ where: eq(schema.sessions.id, sessionId) });
  if (!session) return;
  await loadManagedModule(user, session.moduleId);
  const recorded = await (await getDb())
    .select({ id: schema.attendances.sessionId })
    .from(schema.attendances)
    .where(and(eq(schema.attendances.sessionId, sessionId), eq(schema.attendances.simulated, false)))
    .limit(1);
  if (recorded.length)
    return { ok: false, message: "Anwesenheit erfasst, Termin bleibt erhalten." };
  const mod = await (await getDb()).query.modules.findFirst({ where: eq(schema.modules.id, session.moduleId) });
  // Kommende Termine: angemeldete Schüler per Mail informieren (falls Mailversand eingerichtet).
  if (mod && session.startsAt.getTime() > Date.now()) {
    const when = `${formatDayShort(session.startsAt)}, ${formatTimeRange(session.startsAt, session.durationMinutes)}`;
    await sendMails(
      (await enrolledRecipients(mod.id)).map((r) => ({
        to: r.email,
        subject: `Termin abgesagt: ${mod.title} am ${formatDayShort(session.startsAt)}`,
        text: `Hallo ${r.firstName},\n\nder Termin von „${mod.title}“ am ${when}${mod.location ? ` (${mod.location})` : ""} wurde abgesagt.\n\nDie weiteren Termine findest du in ChoiceFTM.`,
      })),
    );
  }
  await (await getDb()).delete(schema.sessions).where(eq(schema.sessions.id, sessionId));
  revalidatePath(`/module/${session.moduleId}`);
}

/** Aktive angemeldete Schüler eines Moduls (für Benachrichtigungen). */
async function enrolledRecipients(moduleId: string) {
  return (await getDb())
    .select({ email: schema.users.email, firstName: schema.users.firstName })
    .from(schema.enrollments)
    .innerJoin(schema.users, eq(schema.users.id, schema.enrollments.studentId))
    .where(and(eq(schema.enrollments.moduleId, moduleId), eq(schema.users.active, true)));
}

// Anmeldung ───────────────────────────────────────────────────────────────────

export type EnrollResult = { ok: boolean; message: string };

/** Schüler meldet sich selbst an (nur im Anmeldezeitraum, nur bei freiem Platz). */
export async function enrollAction(moduleId: string): Promise<EnrollResult> {
  const user = await assertUser("STUDENT");
  const db = await getDb();
  const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId), with: { schoolYear: true } });
  if (!mod) return { ok: false, message: "Modul nicht gefunden." };
  const now = await getNow();
  // Erster Termin: bis kurz davor ist nach dem Anmeldezeitraum noch eine Nachmeldung möglich
  const [{ first }] = (await db.select({ first: sql<number | null>`min(${schema.sessions.startsAt})` }).from(schema.sessions).where(eq(schema.sessions.moduleId, mod.id))) as [{ first: number | null }];
  if (!canEnroll({ ...mod, firstSession: first }, await schoolToday(), now)) return { ok: false, message: "Für dieses Modul ist die Anmeldung gerade nicht möglich." };
  if (!gradeAllowed(mod.grades, user.className))
    return { ok: false, message: `Dieses Modul gibt es nur für die ${gradesLabel(mod.grades)}.` };
  const clash = (await studentClashes(user.id, mod.schoolYearId)).get(mod.id);
  if (clash)
    return {
      ok: false,
      message: `Überschneidet sich mit „${clash.otherTitle}“ (z. B. ${formatDayShort(new Date(clash.startsAt))}). Bitte wende dich an die Lehrperson.`,
    };
  if ((await studentLimitBlocks(user.id, mod.schoolYear)).has(mod.id))
    return { ok: false, message: limitMessage(mod.schoolYear.maxParallelModules) };

  // Platzprüfung und Eintrag in einer Anweisung: Bei gleichzeitigen Anmeldungen
  // kann das Modul dadurch nicht überbucht werden.
  const result = await db.run(
    sqlInsertIfSeat(crypto.randomUUID(), user.id, mod.id, mod.maxParticipants),
  );
  if (result.meta.changes === 0) {
    const [{ n }] = (await db.select({ n: count() }).from(schema.enrollments).where(eq(schema.enrollments.moduleId, mod.id))) as [{ n: number }];
    const seat = checkSeat(n, mod.maxParticipants);
    return { ok: false, message: seat.ok ? "Du bist bereits angemeldet." : seat.reason };
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    message:
      mod.registrationEnd !== null && mod.registrationEnd - now > UNDO_ENROLL_MINUTES * 60_000
        ? `Du bist für „${mod.title}“ angemeldet. Bis zum Anmeldeschluss (${formatDateTime(mod.registrationEnd)}) kannst du dich noch abmelden, danach ist es verbindlich.`
        : `Du bist für „${mod.title}“ verbindlich angemeldet. Falls das ein Versehen war, kannst du dich noch ${UNDO_ENROLL_MINUTES} Minuten lang wieder abmelden.`,
  };
}

/**
 * Schüler meldet sich selbst wieder ab: bis zum Ende des Anmeldezeitraums, mindestens aber
 * UNDO_ENROLL_MINUTES nach der Anmeldung (siehe undoEnrollDeadline). Danach ist die Anmeldung
 * verbindlich und nur Lehrperson, Klassenvorstand oder Administration können austragen.
 */
export async function undoEnrollAction(moduleId: string): Promise<EnrollResult> {
  const user = await assertUser("STUDENT");
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.enrollments.id, at: schema.enrollments.createdAt, registrationEnd: schema.modules.registrationEnd })
    .from(schema.enrollments)
    .innerJoin(schema.modules, eq(schema.modules.id, schema.enrollments.moduleId))
    .where(and(eq(schema.enrollments.studentId, user.id), eq(schema.enrollments.moduleId, moduleId)));
  if (!row) return { ok: true, message: "Du bist nicht (mehr) angemeldet." };
  if (!undoEnrollDeadline(row.at, row.registrationEnd, await getNow()))
    return { ok: false, message: "Der Anmeldeschluss ist vorbei, die Anmeldung ist jetzt verbindlich. Bei Fragen hilft dir die Lehrperson." };
  await db.delete(schema.enrollments).where(eq(schema.enrollments.id, row.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "Du bist wieder abgemeldet." };
}

function limitMessage(limit: number): string {
  return `Du besuchst in diesem Zeitraum schon ${limit} Module gleichzeitig (Höchstgrenze). Bitte wende dich an die Lehrperson.`;
}

function sqlInsertIfSeat(id: string, studentId: string, moduleId: string, max: number) {
  return sql`INSERT OR IGNORE INTO enrollments (id, student_id, module_id)
    SELECT ${id}, ${studentId}, ${moduleId}
    WHERE (SELECT count(*) FROM enrollments WHERE module_id = ${moduleId}) < ${max}`;
}

/** Lehrperson (eigenes Modul) oder Admin trägt Schüler ein: jederzeit, auch über die Höchstzahl hinaus (mit Hinweis). */
export async function staffEnrollAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const mod = await loadManagedModule(user, String(formData.get("moduleId")));
  const moduleId = mod.id;
  const db = await getDb();
  const className = String(formData.get("klasse") ?? "").trim();
  let students: { id: string; className: string | null }[];
  if (className) {
    // Ganze Klasse: alle aktiven Schüler dieser Klasse (bereits Eingetragene bleiben unverändert)
    students = await db
      .select({ id: schema.users.id, className: schema.users.className })
      .from(schema.users)
      .where(and(eq(schema.users.className, className), eq(schema.users.role, "STUDENT"), eq(schema.users.active, true)));
    if (!students.length) return { errors: { klasse: "In dieser Klasse gibt es keine aktiven Schüler." } };
  } else {
    const ids = formData.getAll("studentId").map(String).filter(Boolean);
    if (!ids.length) return { errors: { studentId: "Bitte einen Schüler wählen." } };
    students = await db
      .select({ id: schema.users.id, className: schema.users.className })
      .from(schema.users)
      .where(and(inArray(schema.users.id, ids.slice(0, 90)), eq(schema.users.role, "STUDENT"), eq(schema.users.active, true)));
  }
  // Pakete zu 25 Zeilen bleiben unter der D1-Grenze von 100 Parametern pro Anweisung
  for (const rows of chunk(students, 25))
    await db
      .insert(schema.enrollments)
      .values(rows.map((s) => ({ studentId: s.id, moduleId })))
      .onConflictDoNothing();
  const [{ n }] = (await db.select({ n: count() }).from(schema.enrollments).where(eq(schema.enrollments.moduleId, moduleId))) as [{ n: number }];
  // Lehrpersonen dürfen auch Schüler anderer Klassenstufen eintragen, bekommen aber einen Hinweis.
  const outside = students.filter((s) => !gradeAllowed(mod.grades, s.className)).length;
  revalidatePath("/", "layout");
  return {
    ok: true,
    message:
      (className ? `Klasse ${className} eingetragen (${students.length} Schüler).` : "Eingetragen.") +
      (n > mod.maxParticipants ? ` Achtung: ${n} Teilnehmer bei höchstens ${mod.maxParticipants}.` : "") +
      (outside ? ` Hinweis: Das Modul ist nur für die ${gradesLabel(mod.grades)} gedacht (${outside === 1 ? "1 Schüler passt" : `${outside} Schüler passen`} nicht).` : ""),
  };
}

export async function staffUnenrollAction(moduleId: string, studentId: string): Promise<void> {
  const user = await assertUser("ADMIN", "TEACHER");
  await loadManagedModule(user, moduleId);
  await (await getDb())
    .delete(schema.enrollments)
    .where(and(eq(schema.enrollments.moduleId, moduleId), eq(schema.enrollments.studentId, studentId)));
  revalidatePath("/", "layout");
}

/**
 * Modul fürs nächste Semester übernehmen: gleiche Angaben, Termine um ganze Wochen
 * in das 2. Semester verschoben. Anmeldungen werden nicht übernommen, Schüler wählen neu.
 */
export async function copyToNextSemesterAction(moduleId: string): Promise<void> {
  const user = await assertUser("ADMIN", "TEACHER");
  const mod = await loadManagedModule(user, moduleId);
  const db = await getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, mod.schoolYearId) });
  if (!year) return;
  const sessions = (await db.select().from(schema.sessions).where(eq(schema.sessions.moduleId, mod.id))).sort((x, y) => +x.startsAt - +y.startsAt);
  const id = crypto.randomUUID();
  let rows: { moduleId: string; startsAt: Date; durationMinutes: number }[];
  let startDate: string;
  let endDate: string;
  const first = sessions[0] && utcToZoned(sessions[0].startsAt);
  if (mod.schedule === "WEEKLY" && first) {
    // Wöchentlich: im 2. Semester wieder jede Woche am gleichen Tag zur gleichen Zeit, bis Semesterende,
    // ohne Ferien und Feiertage (laut Bildungsministerium)
    const { dates } = semesterDates(semesterBounds(year, 2), weekdayOf(first.day), year.freeDays);
    rows = dates.map((d) => ({ moduleId: id, startsAt: zonedToUtc(d, first.time), durationMinutes: sessions[0]!.durationMinutes }));
    startDate = dates[0] ?? semester2Start(year);
    endDate = dates.at(-1) ?? year.endDate;
  } else {
    // Sonst: gleicher Wochentag, ganze Wochen später
    const target = semester2Start(year);
    const weeks = Math.max(1, Math.ceil((Date.parse(target) - Date.parse(mod.startDate)) / (7 * 86400000)));
    const shift = weeks * 7;
    endDate = addDays(mod.endDate, shift) > year.endDate ? year.endDate : addDays(mod.endDate, shift);
    startDate = addDays(mod.startDate, shift);
    rows = sessions
      .map((s) => {
        // In Ortszeit verschieben, damit die Uhrzeit auch über die Zeitumstellung gleich bleibt
        const { day, time } = utcToZoned(s.startsAt);
        return { moduleId: id, startsAt: zonedToUtc(addDays(day, shift), time), durationMinutes: s.durationMinutes };
      })
      .filter((s) => utcToZoned(s.startsAt).day <= year.endDate);
  }
  const { id: _old, number: _n, createdAt: _c, registrationStart: _rs, registrationEnd: _re, coTeacherIds, ...rest } = mod;
  void _old; void _n; void _c; void _rs; void _re;
  // Anmeldung fürs 2. Semester: wieder 2 Wochen vor dem (neuen) Beginn bis zum Vortag
  const reg = defaultRegistrationWindow(startDate);
  await db.batch([
    db.insert(schema.modules).values({
      ...rest,
      id,
      number: NEXT_NUMBER,
      startDate,
      endDate,
      registrationStart: zonedToUtc(reg.from, "00:00").getTime(),
      registrationEnd: zonedToUtc(reg.until, "23:59").getTime(),
    }),
    ...(await coTeacherStatements(id, coTeacherIds)),
    ...chunk(rows, 20).map((r) => db.insert(schema.sessions).values(r)),
  ] as [never, ...never[]]);
  revalidatePath("/", "layout");
  redirect(`/module/${id}/bearbeiten?kopiert=1`);
}

// Anwesenheit ─────────────────────────────────────────────────────────────────

/**
 * Speichert die Anwesenheit eines Termins. Erlaubt ab dem Tag des Termins.
 * Formularfelder: "p:<schülerId>" = "1" (anwesend) oder "0" (abwesend); fehlend = nicht erfasst.
 */
export async function saveAttendanceAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertUser("ADMIN", "TEACHER");
  const db = await getDb();
  const session = await db.query.sessions.findFirst({ where: eq(schema.sessions.id, String(formData.get("sessionId"))) });
  if (!session) return { message: "Termin nicht gefunden." };
  await loadManagedModule(user, session.moduleId);
  if (utcToZoned(session.startsAt).day > (await schoolToday()))
    return { message: "Die Anwesenheit kann erst ab dem Tag des Termins erfasst werden." };

  const enrolled = new Set(
    (await db.select({ id: schema.enrollments.studentId }).from(schema.enrollments).where(eq(schema.enrollments.moduleId, session.moduleId))).map(
      (e) => e.id,
    ),
  );
  const rows: { sessionId: string; studentId: string; present: boolean }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("p:") || (value !== "1" && value !== "0")) continue;
    const studentId = key.slice(2);
    if (enrolled.has(studentId)) rows.push({ sessionId: session.id, studentId, present: value === "1" });
  }
  if (!rows.length) return { message: "Bitte für mindestens einen Teilnehmer Anwesend oder Abwesend wählen." };
  const now = new Date();
  await db.batch(
    chunk(rows, 20).map((part) =>
      db
        .insert(schema.attendances)
        .values(part.map((r) => ({ ...r, recordedAt: now, simulated: false })))
        .onConflictDoUpdate({
          target: [schema.attendances.sessionId, schema.attendances.studentId],
          set: { present: sql`excluded.present`, recordedAt: now, simulated: false },
        }),
    ) as [never, ...never[]],
  );
  revalidatePath(`/module/${session.moduleId}`, "layout");
  revalidatePath("/dashboard");
  const present = rows.filter((r) => r.present).length;
  const open = enrolled.size - rows.length;
  return {
    ok: true,
    message: `Anwesenheit gespeichert: ${present} von ${rows.length} anwesend${open > 0 ? `, ${open} noch offen` : ""}.`,
  };
}
