"use server";

import { revalidatePath } from "next/cache";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { assertUser } from "@/lib/auth/session";
import { categoryKey } from "@/lib/categories";
import { COLOR_NAMES, FALLBACK_COLOR, FALLBACK_ICON, isIconName } from "@/lib/icons";
import { formValues, type ActionState } from "@/lib/validation/common";

/**
 * Modulkategorien (nur Administration): anlegen, umbenennen, hervorheben, sortieren, löschen.
 * Module speichern den Schlüssel; Umbenennen ändert also nur die Anzeige.
 */
const labelSchema = z.string().trim().min(2, "Bitte einen Namen mit mindestens 2 Zeichen angeben.").max(40, "Höchstens 40 Zeichen.");

async function all() {
  return (await getDb()).select().from(schema.categories).orderBy(asc(schema.categories.sort), asc(schema.categories.label));
}

function labelTaken(list: { key: string; label: string }[], label: string, except?: string) {
  return list.some((c) => c.key !== except && c.label.toLocaleLowerCase("de") === label.toLocaleLowerCase("de"));
}

/** Icon und Farbe aus dem Formular (unbekannte Werte → Standard). */
function look(formData: FormData) {
  const icon = String(formData.get("icon") ?? "");
  const color = String(formData.get("color") ?? "");
  return {
    icon: isIconName(icon) ? icon : FALLBACK_ICON,
    color: (COLOR_NAMES as string[]).includes(color) ? color : FALLBACK_COLOR,
  };
}

function done() {
  revalidatePath("/", "layout");
}

export async function addCategoryAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const parsed = labelSchema.safeParse(formData.get("label"));
  if (!parsed.success) return { errors: { label: parsed.error.issues[0]!.message }, values: formValues(formData) };
  const list = await all();
  if (labelTaken(list, parsed.data)) return { errors: { label: "Diese Kategorie gibt es schon." }, values: formValues(formData) };
  const sort = list.reduce((max, c) => Math.max(max, c.sort), 0) + 1;
  await (await getDb()).insert(schema.categories).values({
    key: categoryKey(parsed.data, list.map((c) => c.key)),
    label: parsed.data,
    sort,
    highlight: formData.get("highlight") === "on",
    ...look(formData),
  });
  done();
  return { ok: true, message: `Kategorie „${parsed.data}“ angelegt.` };
}

export async function saveCategoryAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const key = String(formData.get("key") ?? "");
  const parsed = labelSchema.safeParse(formData.get("label"));
  if (!parsed.success) return { errors: { label: parsed.error.issues[0]!.message }, values: formValues(formData) };
  const list = await all();
  if (!list.some((c) => c.key === key)) return { message: "Kategorie nicht gefunden." };
  if (labelTaken(list, parsed.data, key)) return { errors: { label: "Diese Kategorie gibt es schon." }, values: formValues(formData) };
  await (await getDb())
    .update(schema.categories)
    .set({ label: parsed.data, highlight: formData.get("highlight") === "on", ...look(formData) })
    .where(eq(schema.categories.key, key));
  done();
  return { ok: true, message: "Gespeichert." };
}

/** Eine Kategorie in der Reihenfolge (Filterleiste, Auswahl) nach oben oder unten schieben. */
export async function moveCategoryAction(key: string, direction: -1 | 1): Promise<void> {
  await assertUser("ADMIN");
  const list = await all();
  const i = list.findIndex((c) => c.key === key);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  const db = await getDb();
  await db.batch(
    list.map((c, n) => db.update(schema.categories).set({ sort: n + 1 }).where(eq(schema.categories.key, c.key))) as [never, ...never[]],
  );
  done();
}

/** Kategorie löschen. Module darin bekommen vorher die gewählte Ersatzkategorie. */
export async function deleteCategoryAction(_: ActionState, formData: FormData): Promise<ActionState> {
  await assertUser("ADMIN");
  const key = String(formData.get("key") ?? "");
  const target = String(formData.get("target") ?? "");
  const list = await all();
  const cat = list.find((c) => c.key === key);
  if (!cat) return { message: "Kategorie nicht gefunden." };
  if (list.length <= 1) return { message: "Die letzte Kategorie kann nicht gelöscht werden." };
  const db = await getDb();
  const n = (await db.all<{ n: number }>(sql`SELECT count(*) AS n FROM modules WHERE category = ${key}`))[0]?.n ?? 0;
  if (n > 0 && (!target || target === key || !list.some((c) => c.key === target)))
    return { errors: { target: "Bitte wählen, in welche Kategorie die Module wechseln." } };
  // Ein Batch läuft als Transaktion: Module wechseln und Kategorie verschwindet gemeinsam.
  await db.batch([
    db.update(schema.modules).set({ category: target || key }).where(eq(schema.modules.category, key)),
    db.delete(schema.categories).where(eq(schema.categories.key, key)),
  ]);
  done();
  const to = list.find((c) => c.key === target)?.label;
  return { ok: true, message: n > 0 ? `„${cat.label}“ gelöscht, ${n} Module sind jetzt in „${to}“.` : `„${cat.label}“ gelöscht.` };
}
