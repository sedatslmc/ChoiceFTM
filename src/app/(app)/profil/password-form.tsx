"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/server/auth-actions";
import { FormMessage } from "@/components/app/form-message";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate key={state.ok ? "ok" : "form"}>
      <FormMessage state={state} />
      <Field label="Aktuelles Passwort" htmlFor="current" error={e.current}>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="Neues Passwort" htmlFor="password" error={e.password} hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Neues Passwort wiederholen" htmlFor="confirm" error={e.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton pendingText="Speichern …">Passwort speichern</SubmitButton>
    </form>
  );
}
