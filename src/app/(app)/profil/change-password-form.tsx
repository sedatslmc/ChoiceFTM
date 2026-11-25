"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePasswordAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);
  const e = state.errors ?? {};

  return (
    <form ref={formRef} action={action} noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Passwort ändern</CardTitle>
          <CardDescription>Mindestens 10 Zeichen, mit Buchstaben und Ziffern.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
          <Field label="Aktuelles Passwort" htmlFor="current" error={e.current}>
            <Input id="current" name="current" type="password" autoComplete="current-password" aria-invalid={!!e.current} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Neues Passwort" htmlFor="password" error={e.password}>
              <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={!!e.password} />
            </Field>
            <Field label="Wiederholen" htmlFor="confirm" error={e.confirm}>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" aria-invalid={!!e.confirm} />
            </Field>
          </div>
        </CardContent>
        <CardFooter>
          <SubmitButton pendingText="Wird gespeichert …">Passwort ändern</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
