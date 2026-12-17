"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { classListError, cohortOf, gradeOf, LAST_GRADE, nextClass, parseClasses, serializeClasses } from "@/lib/classes";
import { getDb, schema } from "@/db";
import { getYears, recordClasses } from "@/lib/data";
import { ROLES } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { assertUser } from "@/lib/auth/session";
import {
  checkboxSchema, daySchema, emailSchema, formValues, intSchema, nameSchema, passwordSchema, toFieldErrors,
  type ActionState,
} from "@/lib/validation/common";

// Schuljahre ──────────────────────────────────────────────────────────────────

const yearSchema = z
  .object({
    name: z.string().trim().min(1, "Name ist erforderlich.").max(40),
    startDate: daySchema("Beginn"),
    endDate: daySchema("Ende"),
    targetHours: intSchema("Stundenziel", 1, 2000),
    maxParallelModules: intSchema("Höchstens gleichzeitig", 1, 20),
    semester2Start: z
      .string()
      .optional()
      .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)),
    classes: z.string().max(4000).optional().transform(serializeClasses),
    active: checkboxSchema,
  })
  .superRefine((d, ctx) => {
    const error = classListError(parseClasses(d.classes));
    if (error) ctx.addIssue({ code: "custom", path: ["classes"], message: error });
  })
  .refine((d) => d.endDate > d.startDate, { path: ["endDate"], message: "Das Ende muss nach dem Beginn liegen." })
  .refine((d) => d.semester2Start === null || (d.semester2Start > d.startDate && d.semester2Start < d.endDate), {
    path: ["semester2Start"],
    message: "Der Beginn des 2. Semesters muss innerhalb des Schuljahres liegen.",
  });

export async function saveSchoolYearAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const parsed = yearSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const id = String(formData.get("id") ?? "");
  const db = await getDb();
  const duplicate = await db.query.schoolYears.findFirst({
    where: id
      ? and(eq(schema.schoolYears.name, parsed.data.name), ne(schema.schoolYears.id, id))
      : eq(schema.schoolYears.name, parsed.data.name),
  });
  if (duplicate) return { errors: { name: "Ein Schuljahr mit diesem Namen gibt es schon." }, values: formValues(formData) };

  const isFirst = !id && !(await db.query.schoolYears.findFirst());
  const values = { ...parsed.data, active: parsed.data.active || isFirst };
  let yearId = id;
  if (id) await db.update(schema.schoolYears).set(values).where(eq(schema.schoolYears.id, id));
  else yearId = (await db.insert(schema.schoolYears).values(values).returning())[0]!.id;
  // Genau ein aktives Schuljahr
  if (values.active)
    await db.update(schema.schoolYears).set({ active: false }).where(ne(schema.schoolYears.id, yearId));
  revalidatePath("/", "layout");
  if (!id) redirect(`/schuljahre/${yearId}?gespeichert=1`);
  return { ok: true, message: "Gespeichert." };
}

/**
 * Schuljahreswechsel: alle aktiven Schüler ohne Klasse im (aktiven) Schuljahr rücken auf
 * (3. → 4., 4. → 5. Klasse, Buchstabe und Zusatz bleiben). Nach der 5. Klasse ist die
 * Schulzeit vorbei: das Konto wird deaktiviert, alle Stunden, Module und Zertifikate bleiben.
 * Die bisherige Klasse wird vorher im Vorjahr festgehalten. Mehrfach ausführbar: wer schon
 * eine Klasse in diesem Jahr hat (neu registriert, von Hand geändert), bleibt unverändert.
 */
export async function promoteClassesAction(yearId: string): Promise<{ ok: boolean; message: string }> {
  await assertUser("ADMIN");
  const years = await getYears();
  const year = years.find((y) => y.id === yearId);
  if (!year?.active) return { ok: false, message: "Nur im aktiven Schuljahr möglich." };
  const previous = years.find((y) => y.startDate < year.startDate);
  const db = await getDb();
  const students = await db
    .select({ id: schema.users.id, className: schema.users.className })
    .from(schema.users)
    .where(and(eq(schema.users.role, "STUDENT"), eq(schema.users.active, true)));
  const history = await db.select().from(schema.classHistory);
  const placed = new Set(history.filter((h) => h.schoolYearId === year.id).map((h) => h.studentId));
  const previousRow = new Map(previous ? history.filter((h) => h.schoolYearId === previous.id).map((h) => [h.studentId, h]) : []);

  const statements = [];
  let moved = 0;
  let graduated = 0;
  for (const s of students) {
    if (placed.has(s.id) || !s.className) continue;
    const next = nextClass(s.className);
    const isGraduate = next === null && /^\s*\d/.test(s.className);
    if (!next && !isGraduate) continue; // Klasse ohne Jahrgang: von Hand zuordnen
    // Jahrgang bleibt: 3aWF Jahrgang 27 wird 4aWF Jahrgang 27
    const cohort = previousRow.get(s.id)?.cohort ?? (previous ? cohortOf(s.className, previous.endDate) : null);
    if (previous && !previousRow.has(s.id))
      statements.push(
        db.insert(schema.classHistory).values({ studentId: s.id, schoolYearId: previous.id, className: s.className, cohort }).onConflictDoNothing(),
      );
    if (next) {
      statements.push(db.update(schema.users).set({ className: next }).where(eq(schema.users.id, s.id)));
      statements.push(db.insert(schema.classHistory).values({ studentId: s.id, schoolYearId: year.id, className: next, cohort }));
      moved++;
    } else {
      statements.push(db.update(schema.users).set({ active: false, loginKey: crypto.randomUUID() }).where(eq(schema.users.id, s.id)));
      graduated++;
    }
  }
  // Klassenvorstände wandern mit ihrer Klasse (nur beim ersten Wechsel in dieses Jahr):
  // 5. Klassen sind fertig, dann 4. → 5., dann 3. → 4.; die neuen 3. Klassen bekommen einen neuen Klassenvorstand.
  let headsMoved = 0;
  if (!year.promotedAt) {
    const heads = await db.select().from(schema.classHeads);
    for (const h of heads.filter((h) => (gradeOf(h.className) ?? 0) >= LAST_GRADE))
      statements.push(db.delete(schema.classHeads).where(eq(schema.classHeads.className, h.className)));
    for (const h of heads.filter((h) => nextClass(h.className)).sort((a, b) => (gradeOf(b.className) ?? 0) - (gradeOf(a.className) ?? 0))) {
      statements.push(db.update(schema.classHeads).set({ className: nextClass(h.className)! }).where(eq(schema.classHeads.className, h.className)));
      headsMoved++;
    }
    statements.push(db.update(schema.schoolYears).set({ promotedAt: Date.now() }).where(eq(schema.schoolYears.id, year.id)));
  }
  // Ein Batch läuft als Transaktion; die Reihenfolge oben bleibt erhalten.
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50) as [never, ...never[]]);
  revalidatePath("/", "layout");
  if (!moved && !graduated) return { ok: true, message: "Alle Schüler haben schon eine Klasse in diesem Schuljahr." };
  return {
    ok: true,
    message: `${moved} Schüler eine Klasse aufgestiegen${graduated ? `, ${graduated} nach der 5. Klasse verabschiedet (Konto deaktiviert, Daten bleiben)` : ""}${
      headsMoved ? `, ${headsMoved === 1 ? "1 Klassenvorstand" : `${headsMoved} Klassenvorstände`} mitgewandert` : ""
    }.`,
  };
}

/**
 * Klasse befüllen: Die Administration legt fest, wer in einer Klasse ist (z. B. die neuen
 * 3. Klassen nach dem Schuljahreswechsel). Nur im aktiven Schuljahr, nur für Schüler.
 */
export async function assignClassAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const yearId = String(formData.get("yearId") ?? "");
  const klasse = String(formData.get("klasse") ?? "");
  const ids = formData.getAll("studentId").map(String).filter(Boolean);
  const year = (await getYears()).find((y) => y.id === yearId);
  if (!year?.active) return { message: "Klassen lassen sich nur im aktiven Schuljahr zuteilen." };
  if (!parseClasses(year.classes).includes(klasse)) return { message: "Diese Klasse gibt es im Schuljahr nicht." };
  if (!ids.length) return { message: "Bitte mindestens einen Schüler auswählen." };
  const db = await getDb();
  const students = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, "STUDENT"), inArray(schema.users.id, ids.slice(0, 90))));
  const found = students.map((s) => s.id);
  if (!found.length) return { message: "Keine Schüler gefunden." };
  await db.update(schema.users).set({ className: klasse }).where(inArray(schema.users.id, found));
  await recordClasses(found.map((id) => ({ studentId: id, className: klasse })));
  revalidatePath("/", "layout");
  return { ok: true, message: `${found.length === 1 ? "1 Schüler" : `${found.length} Schüler`} in die ${klasse} eingeteilt.` };
}

/** Schüler aus seiner Klasse nehmen (z. B. falsch zugeteilt); seine früheren Jahre bleiben. */
export async function removeFromClassAction(studentId: string): Promise<{ ok: boolean; message: string }> {
  await assertUser("ADMIN");
  const year = (await getYears()).find((y) => y.active);
  const db = await getDb();
  await db.update(schema.users).set({ className: null }).where(and(eq(schema.users.id, studentId), eq(schema.users.role, "STUDENT")));
  if (year)
    await db
      .delete(schema.classHistory)
      .where(and(eq(schema.classHistory.studentId, studentId), eq(schema.classHistory.schoolYearId, year.id)));
  revalidatePath("/", "layout");
  return { ok: true, message: "Aus der Klasse genommen." };
}

const shortCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(8, "Kürzel ist zu lang.")
  .regex(/^[A-ZÄÖÜ]*$/, "Kürzel nur aus Buchstaben, z. B. ANW.")
  .optional()
  .transform((v) => v || null);

// Benutzer ────────────────────────────────────────────────────────────────────

const userSchema = z.object({
  // Bei Lehrpersonen darf der Vorname leer bleiben (Pflicht nur bei Schülern, siehe saveUserAction)
  firstName: z.string().trim().max(100, "Vorname ist zu lang."),
  lastName: nameSchema("Nachname"),
  email: emailSchema,
  role: z.enum(ROLES, { error: "Bitte eine Rolle wählen." }),
  className: z.string().trim().max(20).optional().transform((v) => v || null),
  shortCode: shortCodeSchema,
  active: checkboxSchema,
});

export async function saveUserAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const me = await assertUser("ADMIN");
  const id = String(formData.get("id") ?? "");
  const raw = Object.fromEntries(formData);
  const parsed = userSchema
    .extend({ password: id ? z.string().optional() : passwordSchema })
    .safeParse({ ...raw, active: id ? raw.active : "on" });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const { password, ...data } = parsed.data;
  if (data.role === "STUDENT" && !data.firstName) return { errors: { firstName: "Vorname ist erforderlich." }, values: formValues(formData) };
  if (data.role !== "STUDENT") data.className = null;
  else data.shortCode = null;

  const db = await getDb();
  const clash = await db.query.users.findFirst({ where: eq(schema.users.email, data.email) });
  if (clash && clash.id !== id) return { errors: { email: "Diese E-Mail-Adresse ist schon vergeben." }, values: formValues(formData) };
  if (data.shortCode) {
    const codeClash = await db.query.users.findFirst({ where: eq(schema.users.shortCode, data.shortCode) });
    if (codeClash && codeClash.id !== id) return { errors: { shortCode: "Dieses Kürzel ist schon vergeben." }, values: formValues(formData) };
  }
  if (id === me.id && (data.role !== "ADMIN" || !data.active))
    return { message: "Du kannst dir die Administratorrolle nicht selbst entziehen.", values: formValues(formData) };

  if (id) {
    const newPassword = password?.trim();
    if (newPassword) {
      const check = passwordSchema.safeParse(newPassword);
      if (!check.success) return { errors: { password: check.error.issues[0]!.message }, values: formValues(formData) };
    }
    const existing = await db.query.users.findFirst({ where: eq(schema.users.id, id) });
    if (!existing) return { message: "Benutzer nicht gefunden." };
    const logout = Boolean(newPassword) || (existing.active && !data.active) || existing.role !== data.role;
    await db
      .update(schema.users)
      .set({
        ...data,
        ...(newPassword ? { passwordHash: await hashPassword(newPassword), failedLogins: 0, lockedUntil: null } : {}),
        ...(logout ? { loginKey: crypto.randomUUID() } : {}),
      })
      .where(eq(schema.users.id, id));
    if (data.role === "STUDENT" && data.className !== existing.className) await recordClasses([{ studentId: id, className: data.className }]);
    revalidatePath("/benutzer");
    return { ok: true, message: newPassword ? "Gespeichert. Das neue Passwort gilt ab sofort." : "Gespeichert." };
  }
  const [created] = await db.insert(schema.users).values({ ...data, passwordHash: await hashPassword(password!) }).returning({ id: schema.users.id });
  if (data.role === "STUDENT") await recordClasses([{ studentId: created!.id, className: data.className }]);
  revalidatePath("/benutzer");
  redirect("/benutzer?angelegt=1");
}

/**
 * Mehrere Schüler auf einmal anlegen. Eine Zeile pro Person:
 * Vorname;Nachname;E-Mail;Klasse – alle erhalten dasselbe Startpasswort.
 */
export async function importStudentsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const pw = passwordSchema.safeParse(formData.get("password"));
  if (!pw.success) return { errors: { password: pw.error.issues[0]!.message }, values: formValues(formData) };
  const lines = String(formData.get("rows") ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { errors: { rows: "Bitte mindestens eine Zeile eingeben." }, values: formValues(formData) };
  if (lines.length > 500) return { errors: { rows: "Höchstens 500 Zeilen auf einmal." }, values: formValues(formData) };

  const rows: { firstName: string; lastName: string; email: string; className: string | null }[] = [];
  for (const [i, line] of lines.entries()) {
    const [firstName, lastName, email, className] = line.split(/[;,\t]/).map((s) => s.trim());
    const r = z.object({ firstName: nameSchema("Vorname"), lastName: nameSchema("Nachname"), email: emailSchema }).safeParse({ firstName, lastName, email });
    if (!r.success) return { errors: { rows: `Zeile ${i + 1}: ${r.error.issues[0]!.message}` }, values: formValues(formData) };
    rows.push({ ...r.data, className: className || null });
  }
  const db = await getDb();
  const existing = new Set((await db.select({ email: schema.users.email }).from(schema.users)).map((u) => u.email));
  const fresh = rows.filter((r, i) => !existing.has(r.email) && rows.findIndex((x) => x.email === r.email) === i);
  const passwordHash = await hashPassword(pw.data);
  // D1 erlaubt höchstens 100 Parameter pro Anweisung → in Paketen zu 5 Zeilen einfügen.
  for (let i = 0; i < fresh.length; i += 5) {
    const created = await db
      .insert(schema.users)
      .values(fresh.slice(i, i + 5).map((r) => ({ ...r, role: "STUDENT" as const, passwordHash, loginKey: crypto.randomUUID() })))
      .returning({ id: schema.users.id, className: schema.users.className });
    await recordClasses(created.map((u) => ({ studentId: u.id, className: u.className })));
  }
  revalidatePath("/benutzer");
  const skipped = rows.length - fresh.length;
  return { ok: true, message: `${fresh.length} Schüler angelegt${skipped ? `, ${skipped} übersprungen (E-Mail schon vorhanden)` : ""}.` };
}

/**
 * Vornamen von Lehrpersonen auf einmal eintragen. Eine Zeile pro Person:
 * Kürzel und Vorname, z. B. "ANW Andrea" oder "ANW;Andrea". Zeilen ohne Vornamen werden übersprungen.
 */
export async function teacherFirstNamesAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const lines = String(formData.get("rows") ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { errors: { rows: "Bitte mindestens eine Zeile eingeben." }, values: formValues(formData) };
  if (lines.length > 500) return { errors: { rows: "Höchstens 500 Zeilen auf einmal." }, values: formValues(formData) };

  const db = await getDb();
  const teachers = await db
    .select({ id: schema.users.id, shortCode: schema.users.shortCode })
    .from(schema.users)
    .where(ne(schema.users.role, "STUDENT"));
  const byCode = new Map(teachers.filter((t) => t.shortCode).map((t) => [t.shortCode!, t.id]));

  const updates: { id: string; firstName: string }[] = [];
  for (const [i, line] of lines.entries()) {
    const m = /^([\p{L}]+)\s*[;,\t ]\s*(.*)$/u.exec(line) ?? /^([\p{L}]+)$/u.exec(line);
    const code = m?.[1]?.toUpperCase();
    const id = code ? byCode.get(code) : undefined;
    if (!id) return { errors: { rows: `Zeile ${i + 1}: Kürzel „${code ?? line}“ gibt es nicht.` }, values: formValues(formData) };
    const firstName = (m?.[2] ?? "").trim();
    if (firstName.length > 100) return { errors: { rows: `Zeile ${i + 1}: Vorname ist zu lang.` }, values: formValues(formData) };
    if (firstName) updates.push({ id, firstName });
  }
  // Wenige Anweisungen statt einer pro Person (D1: höchstens 100 Parameter pro Anweisung, begrenzte Abfragen pro Aufruf).
  for (let i = 0; i < updates.length; i += 30) {
    const chunk = updates.slice(i, i + 30);
    const cases = sql.join(chunk.map((u) => sql`WHEN ${u.id} THEN ${u.firstName}`), sql` `);
    await db
      .update(schema.users)
      .set({ firstName: sql`CASE ${schema.users.id} ${cases} END` })
      .where(inArray(schema.users.id, chunk.map((u) => u.id)));
  }
  revalidatePath("/", "layout");
  if (!updates.length) return { message: "Kein Vorname eingetragen. Bitte hinter das Kürzel den Vornamen schreiben.", values: formValues(formData) };
  return { ok: true, message: `${updates.length} ${updates.length === 1 ? "Vorname" : "Vornamen"} gespeichert.` };
}
