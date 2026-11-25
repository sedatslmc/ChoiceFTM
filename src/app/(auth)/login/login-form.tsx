"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function LoginForm({ next, passwordChanged }: { next?: string; passwordChanged?: boolean }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {passwordChanged && !state.message && (
        <Alert tone="success">Dein Passwort wurde gespeichert. Du kannst dich jetzt anmelden.</Alert>
      )}
      {state.message && <Alert tone="error">{state.message}</Alert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="E-Mail-Adresse" htmlFor="email" error={state.errors?.email}>
        <Input
          id="email"
          name="email"
          defaultValue={state.values?.email}
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
          aria-invalid={Boolean(state.errors?.email)}
          placeholder="vorname.nachname@schule.org"
        />
      </Field>
      <Field label="Passwort" htmlFor="password" error={state.errors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(state.errors?.password)}
        />
      </Field>
      <div className="flex justify-end">
        <Link href="/passwort-vergessen" className="text-sm font-medium text-primary hover:underline">
          Passwort vergessen?
        </Link>
      </div>
      <SubmitButton className="w-full" size="lg" pendingText="Anmelden …">
        Anmelden
      </SubmitButton>
      <p className="pt-2 text-center text-xs text-muted-foreground">
        Single Sign-on über das Schulkonto folgt in einer späteren Version.
      </p>
    </form>
  );
}
