"use client";

import { useActionState } from "react";
import { classEnrollAction, classResetPasswordAction } from "@/server/class-actions";
import { FormMessage } from "@/components/app/form-message";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/** Klassenvorstand trägt einen Schüler der Klasse in ein Modul ein. */
export function ClassEnrollForm({ studentId, modules }: { studentId: string; modules: { id: string; label: string; full: boolean }[] }) {
  const [state, action] = useActionState(classEnrollAction, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessage state={state} />
      <input type="hidden" name="studentId" value={studentId} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select name="moduleId" aria-label="Modul" defaultValue="" aria-invalid={Boolean(state.errors?.moduleId)}>
          <option value="">Modul wählen …</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.full ? " (voll)" : ""}
            </option>
          ))}
        </Select>
        <SubmitButton variant="secondary">Eintragen</SubmitButton>
      </div>
      {state.errors?.moduleId && <p className="text-xs text-danger">{state.errors.moduleId}</p>}
    </form>
  );
}

/** Klassenvorstand vergibt ein neues Passwort (z. B. wenn ein Schüler es vergessen hat). */
export function ClassPasswordForm({ studentId }: { studentId: string }) {
  const [state, action] = useActionState(classResetPasswordAction, {});
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="studentId" value={studentId} />
      <Field label="Neues Passwort" htmlFor="password" error={state.errors?.password} hint="Mindestens 10 Zeichen. Der Schüler wird auf allen Geräten abgemeldet.">
        <Input id="password" name="password" type="text" autoComplete="off" required />
      </Field>
      <SubmitButton variant="secondary" pendingText="Speichern …">
        Passwort setzen
      </SubmitButton>
    </form>
  );
}
