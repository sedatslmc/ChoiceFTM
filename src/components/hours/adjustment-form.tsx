"use client";

import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/lib/validation/common";
import { addAdjustmentAction } from "@/server/attendance-actions";
import { Alert } from "@/components/ui/alert";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AdjustmentForm({ studentId, schoolYearId }: { studentId: string; schoolYearId: string }) {
  const [state, action] = useActionState(addAdjustmentAction.bind(null, studentId, schoolYearId), {} as ActionState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.errors ?? {};
  return (
    <form ref={ref} action={action} className="space-y-3 rounded-lg border bg-muted/30 p-4">
      <p className="text-sm font-medium">Korrektur hinzufügen</p>
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <Field label="Stunden (±)" htmlFor="adj-hours" error={e.hours}>
          <Input id="adj-hours" name="hours" inputMode="decimal" placeholder="z. B. 4 oder -1,5" defaultValue={state.ok ? "" : state.values?.hours} />
        </Field>
        <Field label="Begründung" htmlFor="adj-reason" error={e.reason}>
          <Input id="adj-reason" name="reason" placeholder="z. B. Sportwoche, Nachholtermin" defaultValue={state.ok ? "" : state.values?.reason} />
        </Field>
      </div>
      <SubmitButton size="sm">Korrektur speichern</SubmitButton>
    </form>
  );
}
