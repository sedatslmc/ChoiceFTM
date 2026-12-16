"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { assertUser } from "@/lib/auth/session";
import { parseClasses } from "@/lib/classes";
import { findTeacher, parseLessons } from "@/lib/lessons";
import { formValues, type ActionState } from "@/lib/validation/common";

/**
 * Administration: normalen Unterricht einer Klasse speichern (ersetzt die bisherigen Blöcke).
 * Mit „alle“ gilt derselbe Unterricht (ohne Lehrpersonen) für alle Klassen des Schuljahres.
 */
export async function saveLessonsAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const yearId = String(formData.get("yearId") ?? "");
  const klasse = String(formData.get("klasse") ?? "");
  const all = formData.get("alle") === "on";
  const db = await getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, yearId) });
  const classes = parseClasses(year?.classes);
  if (!year || !classes.includes(klasse)) return { message: "Klasse nicht gefunden." };

  const { lessons, errors } = parseLessons(String(formData.get("unterricht") ?? ""));
  // Lehrpersonen in Klammern zuordnen
  const teachers = await db
    .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
    .from(schema.users)
    .where(and(inArray(schema.users.role, ["TEACHER", "ADMIN"]), eq(schema.users.active, true)));
  const rows = lessons.map((l) => {
    const found = l.teacher ? findTeacher(teachers, l.teacher) : null;
    if (l.teacher && found === null) errors.push(`Zeile ${l.line}: Lehrperson „${l.teacher}“ nicht gefunden.`);
    if (found === "ambiguous") errors.push(`Zeile ${l.line}: „${l.teacher}“ gibt es mehrmals, bitte Vor- und Nachname schreiben.`);
    return { weekday: l.weekday, startsAt: l.startsAt, endsAt: l.endsAt, subject: l.subject, teacherId: found && found !== "ambiguous" ? found.id : null };
  });
  if (all && rows.some((r) => r.teacherId))
    errors.push("Mit Lehrpersonen gilt der Unterricht nur für diese Klasse (eine Lehrperson kann nicht in allen Klassen gleichzeitig sein).");
  if (errors.length) return { errors: { unterricht: errors.join(" ") }, values: formValues(formData) };

  const targets = all ? classes : [klasse];
  await db.batch([
    db.delete(schema.classLessons).where(and(eq(schema.classLessons.schoolYearId, year.id), inArray(schema.classLessons.className, targets))),
    ...targets.flatMap((c) => rows.map((l) => db.insert(schema.classLessons).values({ schoolYearId: year.id, className: c, ...l }))),
  ] as [never, ...never[]]);
  revalidatePath("/", "layout");
  const what = rows.length === 0 ? "Unterricht entfernt" : `${rows.length === 1 ? "1 Unterrichtsblock" : `${rows.length} Unterrichtsblöcke`} gespeichert`;
  return { ok: true, message: all ? `${what}, für alle ${targets.length} Klassen.` : `${what} (Klasse ${klasse}).` };
}
