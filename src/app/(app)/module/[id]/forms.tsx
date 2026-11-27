"use client";

import { useActionState } from "react";
import { addSessionAction, adminEnrollAction } from "@/server/module-actions";
import { FormMessage } from "@/components/app/form-message";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AddSessionForm({ moduleId, defaultDuration }: { moduleId: string; defaultDuration: number }) {
  const [state, action] = useActionState(addSessionAction, {});
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
        <Field label="Datum" htmlFor="day" error={e.day} className="col-span-2 sm:col-span-1">
          <Input id="day" name="day" type="date" required />
        </Field>
        <Field label="Uhrzeit" htmlFor="time" error={e.time}>
          <Input id="time" name="time" type="time" defaultValue="14:00" required />
        </Field>
        <Field label="Minuten" htmlFor="durationMinutes" error={e.durationMinutes}>
          <Input id="durationMinutes" name="durationMinutes" type="number" min={5} step={5} defaultValue={defaultDuration} required />
        </Field>
        <SubmitButton variant="secondary" className="col-span-2 sm:col-span-1">
          Termin hinzufügen
        </SubmitButton>
      </div>
    </form>
  );
}

export function AdminEnrollForm({ moduleId, students }: { moduleId: string; students: { id: string; label: string }[] }) {
  const [state, action] = useActionState(adminEnrollAction, {});
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select name="studentId" aria-label="Schüler" defaultValue="" aria-invalid={Boolean(state.errors?.studentId)}>
          <option value="">Schüler wählen …</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
        <SubmitButton variant="secondary">Eintragen</SubmitButton>
      </div>
      {state.errors?.studentId && <p className="text-xs text-danger">{state.errors.studentId}</p>}
    </form>
  );
}
