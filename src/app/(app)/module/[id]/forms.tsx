"use client";

import { useActionState, useEffect, useState } from "react";
import { addSessionAction, staffEnrollAction } from "@/server/module-actions";
import { FormMessage } from "@/components/app/form-message";
import { toast } from "@/components/app/toast";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export function AddSessionForm({ moduleId, defaultFrom, defaultTo }: { moduleId: string; defaultFrom: string; defaultTo: string }) {
  const [state, action] = useActionState(addSessionAction, {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok && state.message) toast(state.message);
  }, [state]);
  return (
    <form action={action} className="space-y-3">
      {!state.ok && <FormMessage state={state} />}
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

export function StaffEnrollForm({
  moduleId,
  students,
  classes,
}: {
  moduleId: string;
  students: { id: string; label: string; className: string | null }[];
  /** Klassen mit Anzahl noch nicht eingetragener Schüler */
  classes: { name: string; open: number }[];
}) {
  const [state, action] = useActionState(staffEnrollAction, {});
  const [classState, classAction] = useActionState(staffEnrollAction, {});
  const [query, setQuery] = useState("");
  // Suche nach Name oder Klasse, z. B. "huber" oder "3a"
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? students.filter((s) => words.every((w) => s.label.toLowerCase().includes(w))) : students;
  // Nach Klassen gruppiert, damit man bei vielen Schülern schnell die richtige findet
  const groups = new Map<string, typeof shown>();
  for (const s of shown) groups.set(s.className ?? "Ohne Klasse", [...(groups.get(s.className ?? "Ohne Klasse") ?? []), s]);
  return (
    <div className="space-y-5">
      {classes.length > 0 && (
        <form action={classAction} className="space-y-2">
          <FormMessage state={classState} />
          <input type="hidden" name="moduleId" value={moduleId} />
          <p className="text-sm font-medium">Ganze Klasse eintragen</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select name="klasse" aria-label="Klasse" defaultValue="" aria-invalid={Boolean(classState.errors?.klasse)}>
              <option value="">Klasse wählen …</option>
              {classes.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.open} noch nicht eingetragen)
                </option>
              ))}
            </Select>
            <SubmitButton variant="secondary">Klasse eintragen</SubmitButton>
          </div>
          {classState.errors?.klasse && <p className="text-xs text-danger">{classState.errors.klasse}</p>}
        </form>
      )}
      <form action={action} className="space-y-2">
        <FormMessage state={state} />
        <input type="hidden" name="moduleId" value={moduleId} />
        {classes.length > 0 && <p className="text-sm font-medium">Einzelne Schüler</p>}
        {students.length > 10 && (
          <Input type="search" aria-label="Schüler suchen" placeholder="Suchen nach Name oder Klasse …" value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select key={query} name="studentId" aria-label="Schüler" defaultValue={shown.length === 1 ? shown[0]!.id : ""} aria-invalid={Boolean(state.errors?.studentId)}>
            <option value="">{words.length ? `${shown.length} Treffer – Schüler wählen …` : "Schüler wählen …"}</option>
            {[...groups].map(([name, list]) => (
              <optgroup key={name} label={name}>
                {list.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          <SubmitButton variant="secondary">Eintragen</SubmitButton>
        </div>
        {state.errors?.studentId && <p className="text-xs text-danger">{state.errors.studentId}</p>}
      </form>
    </div>
  );
}
