"use server";

import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { needsSetup } from "@/lib/setup";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { emailSchema, formValues, nameSchema, passwordSchema, toFieldErrors, type ActionState } from "@/lib/validation/common";

const setupSchema = z
  .object({
    firstName: nameSchema("Vorname"),
    lastName: nameSchema("Nachname"),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
    code: z.string().optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Die Passwörter stimmen nicht überein." });

/**
 * Ersteinrichtung: legt den ersten Administrator an, solange die Datenbank
 * noch keine Benutzer enthält. Ist SETUP_CODE gesetzt, muss er angegeben werden.
 */
export async function setupAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = setupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  const expected = env("SETUP_CODE");
  if (expected && parsed.data.code !== expected) return { errors: { code: "Der Einrichtungscode ist falsch." }, values: formValues(formData) };
  if (!(await needsSetup())) return { message: "Die Einrichtung ist bereits abgeschlossen. Bitte melde dich an." };

  const { firstName, lastName, email, password } = parsed.data;
  const id = crypto.randomUUID();
  const hash = await hashPassword(password);
  const now = Date.now();
  // Atomar: nur einfügen, wenn weiterhin kein Konto existiert.
  const result = await getDb().run(sql`
    insert into ${schema.users} (id, email, first_name, last_name, role, status, password_hash, email_verified_at, created_at, updated_at)
    select ${id}, ${email}, ${firstName}, ${lastName}, 'ADMIN', 'ACTIVE', ${hash}, ${now}, ${now}, ${now}
    where not exists (select 1 from ${schema.users})`);
  if (result.meta.changes === 0) return { message: "Die Einrichtung ist bereits abgeschlossen. Bitte melde dich an." };

  await audit({ actorId: id, action: "setup.complete", entityType: "User", entityId: id });
  await createSession(id);
  redirect("/dashboard");
}
