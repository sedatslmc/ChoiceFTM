"use client";

import { useActionState, useState } from "react";
import { registerAction } from "@/server/auth-actions";
import { namesFromStudentEmail, STUDENT_EMAIL_DOMAIN } from "@/lib/student-email";
import { Alert } from "@/components/ui/alert";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function RegisterForm({ classes }: { classes: string[] }) {
  const [state, action] = useActionState(registerAction, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const [names, setNames] = useState({ firstName: v.firstName ?? "", lastName: v.lastName ?? "" });
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <Field label="Schul-E-Mail-Adresse" htmlFor="email" error={e.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
          defaultValue={v.email}
          placeholder={`vorname.nachname@${STUDENT_EMAIL_DOMAIN}`}
          aria-invalid={Boolean(e.email)}
          onChange={(ev) => {
            const n = namesFromStudentEmail(ev.target.value);
            if (n) setNames(n);
          }}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vorname" htmlFor="firstName" error={e.firstName}>
          <Input id="firstName" name="firstName" value={names.firstName} onChange={(ev) => setNames({ ...names, firstName: ev.target.value })} required />
        </Field>
        <Field label="Nachname" htmlFor="lastName" error={e.lastName}>
          <Input id="lastName" name="lastName" value={names.lastName} onChange={(ev) => setNames({ ...names, lastName: ev.target.value })} required />
        </Field>
      </div>
      <Field label="Klasse" htmlFor="className" error={e.className}>
        <Select id="className" name="className" defaultValue={v.className ?? ""} required aria-invalid={Boolean(e.className)}>
          <option value="" disabled>
            Bitte wählen …
          </option>
          {classes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Passwort" htmlFor="password" error={e.password} hint="Mindestens 10 Zeichen, mit Buchstaben und Ziffern.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Passwort wiederholen" htmlFor="confirm" error={e.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton className="w-full" size="lg" pendingText="Konto wird erstellt …">
        Konto erstellen
      </SubmitButton>
    </form>
  );
}
