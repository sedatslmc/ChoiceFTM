"use client";

import { useActionState } from "react";
import { setupAction } from "@/server/setup-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function SetupForm({ requiresCode }: { requiresCode: boolean }) {
  const [state, action] = useActionState(setupAction, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vorname" htmlFor="firstName" error={e.firstName}>
          <Input id="firstName" name="firstName" autoComplete="given-name" defaultValue={v.firstName} required autoFocus />
        </Field>
        <Field label="Nachname" htmlFor="lastName" error={e.lastName}>
          <Input id="lastName" name="lastName" autoComplete="family-name" defaultValue={v.lastName} required />
        </Field>
      </div>
      <Field label="E-Mail-Adresse" htmlFor="email" error={e.email}>
        <Input id="email" name="email" type="email" autoComplete="email" defaultValue={v.email} required />
      </Field>
      <Field label="Passwort" htmlFor="password" error={e.password} hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Passwort wiederholen" htmlFor="confirm" error={e.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      {requiresCode && (
        <Field label="Einrichtungscode" htmlFor="code" error={e.code} hint="Steht in den Einstellungen des Workers (Variable SETUP_CODE).">
          <Input id="code" name="code" autoComplete="off" required />
        </Field>
      )}
      <SubmitButton className="w-full" size="lg" pendingText="Wird eingerichtet …">
        Administrator anlegen
      </SubmitButton>
    </form>
  );
}
