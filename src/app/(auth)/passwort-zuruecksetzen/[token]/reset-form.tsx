"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <input type="hidden" name="token" value={token} />
      <Field label="Neues Passwort" htmlFor="password" error={state.errors?.password} hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required autoFocus />
      </Field>
      <Field label="Passwort wiederholen" htmlFor="confirm" error={state.errors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Wird gespeichert …">
        Passwort speichern
      </SubmitButton>
    </form>
  );
}
