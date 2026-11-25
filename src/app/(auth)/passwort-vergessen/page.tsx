"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft } from "lucide-react";
import { requestPasswordResetAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export default function ForgotPasswordPage() {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Passwort vergessen</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        Gib deine E-Mail-Adresse ein. Wir senden dir einen Link, mit dem du ein neues Passwort festlegen kannst.
      </p>
      <form action={action} className="space-y-4" noValidate>
        {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
        <Field label="E-Mail-Adresse" htmlFor="email" error={state.errors?.email}>
          <Input id="email" name="email"
          defaultValue={state.values?.email} type="email" autoComplete="email" required autoFocus />
        </Field>
        <SubmitButton className="w-full" size="lg" pendingText="Wird gesendet …">
          Link anfordern
        </SubmitButton>
      </form>
      <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Zurück zur Anmeldung
      </Link>
    </>
  );
}
