"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/validation/common";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function HourTargetForm({
  action,
  yearName,
  defaultHours,
  current,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  yearName: string;
  defaultHours: number;
  current: { targetHours: number; reason: string | null } | null;
}) {
  const [state, formAction] = useActionState(action, {});
  const e = state.errors ?? {};
  return (
    <Card>
      <CardHeader>
        <CardTitle>Stundenziel {yearName}</CardTitle>
        <CardDescription>Standard: {defaultHours} Stunden. Leer lassen für den Standard.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-3" noValidate>
          {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
          <Field label="Individuelles Ziel (Stunden)" htmlFor="targetHours" error={e.targetHours}>
            <Input
              id="targetHours"
              name="targetHours"
              type="number"
              min={0}
              inputMode="numeric"
              placeholder={String(defaultHours)}
              defaultValue={state.values?.targetHours ?? current?.targetHours ?? ""}
            />
          </Field>
          <Field label="Begründung (optional)" htmlFor="reason" error={e.reason}>
            <Input id="reason" name="reason" maxLength={200} defaultValue={state.values?.reason ?? current?.reason ?? ""} placeholder="z. B. Quereinstieg im Halbjahr" />
          </Field>
          <SubmitButton variant="secondary" className="w-full" pendingText="Wird gespeichert …">
            Stundenziel speichern
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
