"use client";

import { useActionState } from "react";
import { requestPasswordResetAction, resetPasswordAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function CodeInput({ error, defaultValue }: { error?: string; defaultValue?: string }) {
  return (
    <Field label="Code aus der E-Mail" htmlFor="code" error={error}>
      <Input
        id="code"
        name="code"
        defaultValue={defaultValue}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        autoFocus
        aria-invalid={Boolean(error)}
        placeholder="123456"
        className="text-center text-xl font-semibold tracking-[0.4em]"
      />
    </Field>
  );
}

export function RequestForm() {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <Field label="E-Mail-Adresse" htmlFor="email" error={state.errors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus defaultValue={state.values?.email} />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Senden …">
        Code schicken
      </SubmitButton>
    </form>
  );
}

export function ResetForm({ email }: { email: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <input type="hidden" name="email" value={email} />
      <CodeInput error={state.errors?.code} defaultValue={state.values?.code} />
      <Field label="Neues Passwort" htmlFor="password" error={state.errors?.password} hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffer.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required aria-invalid={Boolean(state.errors?.password)} />
      </Field>
      <Field label="Passwort wiederholen" htmlFor="confirm" error={state.errors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required aria-invalid={Boolean(state.errors?.confirm)} />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Speichern …">
        Passwort speichern
      </SubmitButton>
    </form>
  );
}
