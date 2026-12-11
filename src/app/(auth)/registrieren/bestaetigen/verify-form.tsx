"use client";

import { useActionState } from "react";
import { resendVerifyCodeAction, verifyEmailAction } from "@/server/auth-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

export function VerifyForm({ email }: { email: string }) {
  const [state, action] = useActionState(verifyEmailAction, {});
  const [resend, resendAction, resending] = useActionState(resendVerifyCodeAction, {});
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4" noValidate>
        {state.message && <Alert tone="error">{state.message}</Alert>}
        <input type="hidden" name="email" value={email} />
        <CodeInput error={state.errors?.code} defaultValue={state.values?.code} />
        <SubmitButton className="w-full" size="lg" pendingText="Prüfen …">
          Bestätigen
        </SubmitButton>
      </form>
      <form action={resendAction} className="text-center">
        <input type="hidden" name="email" value={email} />
        {resend.message && (
          <Alert tone={resend.ok ? "success" : "error"} className="mb-3 text-left">
            {resend.message}
          </Alert>
        )}
        <Button type="submit" variant="ghost" size="sm" disabled={resending}>
          Keinen Code bekommen? Neuen schicken
        </Button>
      </form>
    </div>
  );
}
