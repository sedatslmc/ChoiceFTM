"use client";

import { useActionState, useState } from "react";
import { addSessionAction, staffEnrollAction } from "@/server/module-actions";
import { FormMessage } from "@/components/app/form-message";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AddSessionForm({ moduleId, defaultFrom, defaultTo }: { moduleId: string; defaultFrom: string; defaultTo: string }) {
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
        <Field label="Von" htmlFor="time" error={e.time}>
          <Input id="time" name="time" type="time" step={300} defaultValue={defaultFrom} required />
        </Field>
        <Field label="Bis" htmlFor="endTime" error={e.endTime}>
          <Input id="endTime" name="endTime" type="time" step={300} defaultValue={defaultTo} required />
        </Field>
        <SubmitButton variant="secondary" className="col-span-2 sm:col-span-1">
          Termin hinzufügen
        </SubmitButton>
      </div>
    </form>
  );
}

export function StaffEnrollForm({ moduleId, students }: { moduleId: string; students: { id: string; label: string }[] }) {
  const [state, action] = useActionState(staffEnrollAction, {});
  const [query, setQuery] = useState("");
  // Suche nach Name oder Klasse, z. B. "huber" oder "3a"
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? students.filter((s) => words.every((w) => s.label.toLowerCase().includes(w))) : students;
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      {students.length > 10 && (
        <Input type="search" aria-label="Schüler suchen" placeholder="Suchen nach Name oder Klasse …" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select key={query} name="studentId" aria-label="Schüler" defaultValue={shown.length === 1 ? shown[0]!.id : ""} aria-invalid={Boolean(state.errors?.studentId)}>
          <option value="">{words.length ? `${shown.length} Treffer – Schüler wählen …` : "Schüler wählen …"}</option>
          {shown.map((s) => (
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
