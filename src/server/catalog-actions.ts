"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/session";
import { categorySchema, providerSchema } from "@/lib/validation/catalog";
import { formObject, formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { handleAuthError } from "./action-utils";

const PATH = "/admin/einstellungen";

async function providerNameTaken(name: string, exceptId?: string) {
  const t = schema.providers;
  const [row] = await getDb()
    .select({ id: t.id })
    .from(t)
    .where(exceptId ? and(eq(t.name, name), ne(t.id, exceptId)) : eq(t.name, name))
    .limit(1);
  return Boolean(row);
}

/** Anbieter anlegen (ohne id) oder bearbeiten (mit id). */
export async function saveProviderAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("settings.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = providerSchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  if (await providerNameTaken(parsed.data.name, id ?? undefined)) {
    return { errors: { name: "Ein Anbieter mit diesem Namen existiert bereits." }, values: formValues(formData) };
  }
  const db = getDb();
  const providerId = id ?? crypto.randomUUID();
  if (id) await db.update(schema.providers).set(parsed.data).where(eq(schema.providers.id, id));
  else await db.insert(schema.providers).values({ id: providerId, ...parsed.data });
  await audit({ actorId: actor.id, action: id ? "provider.update" : "provider.create", entityType: "Provider", entityId: providerId });
  revalidatePath(PATH);
  return { ok: true, message: id ? "Anbieter gespeichert." : `Anbieter „${parsed.data.name}“ angelegt.`, values: id ? formValues(formData) : undefined };
}

export async function deleteProviderAction(id: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("settings.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  // Module und Betreuer behalten ihre Daten; der Verweis auf den Anbieter wird entfernt.
  await getDb().delete(schema.providers).where(eq(schema.providers.id, id));
  await audit({ actorId: actor.id, action: "provider.delete", entityType: "Provider", entityId: id });
  revalidatePath(PATH);
  return { ok: true, message: "Anbieter gelöscht." };
}

export async function createCategoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("settings.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = categorySchema.safeParse(formObject(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const db = getDb();
  const exists = await db.query.moduleCategories.findFirst({ where: eq(schema.moduleCategories.name, parsed.data.name) });
  if (exists) return { errors: { name: "Diese Kategorie existiert bereits." }, values: formValues(formData) };
  const id = crypto.randomUUID();
  await db.insert(schema.moduleCategories).values({ id, ...parsed.data });
  await audit({ actorId: actor.id, action: "category.create", entityType: "ModuleCategory", entityId: id });
  revalidatePath(PATH);
  return { ok: true, message: `Kategorie „${parsed.data.name}“ angelegt.` };
}

export async function deleteCategoryAction(id: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("settings.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  await getDb().delete(schema.moduleCategories).where(eq(schema.moduleCategories.id, id));
  await audit({ actorId: actor.id, action: "category.delete", entityType: "ModuleCategory", entityId: id });
  revalidatePath(PATH);
  return { ok: true, message: "Kategorie gelöscht." };
}
