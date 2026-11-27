"use client";

import { useActionState } from "react";
import type { SchoolYear } from "@/db/schema";
import { saveSchoolYearAction } from "@/server/admin-actions";
import { FormMessage } from "@/components/app/form-message";
import { Checkbox, Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";


export function YearForm({ year, localTimes }: { year?: SchoolYear; localTimes: { start: string; end: string } }) {
  const [state, action] = useActionState(saveSchoolYearAction, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const val = (k: string, fallback: string | number | undefined) => v[k] ?? (fallback === undefined ? "" : String(fallback));
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      {year && <input type="hidden" name="id" value={year.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" error={e.name} hint="z. B. 2026/27">
          <Input id="name" name="name" defaultValue={val("name", year?.name)} required />
        </Field>
        <Field label="Stundenziel pro Schüler" htmlFor="targetHours" error={e.targetHours} hint="Standard: 175 Stunden">
          <Input id="targetHours" name="targetHours" type="number" min={1} defaultValue={val("targetHours", year?.targetHours ?? 175)} required />
        </Field>
        <Field label="Beginn" htmlFor="startDate" error={e.startDate}>
          <Input id="startDate" name="startDate" type="date" defaultValue={val("startDate", year?.startDate)} required />
        </Field>
        <Field label="Ende" htmlFor="endDate" error={e.endDate}>
          <Input id="endDate" name="endDate" type="date" defaultValue={val("endDate", year?.endDate)} required />
        </Field>
      </div>
      <fieldset className="space-y-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-medium">Anmeldezeitraum für Schüler</legend>
        <p className="text-xs text-muted-foreground">
          In diesem Zeitraum können sich Schüler selbst an- und abmelden. Danach ändert nur noch die Administration die Anmeldungen.
          Leer lassen, wenn die Anmeldung noch nicht freigeschaltet ist.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Von" htmlFor="registrationStart" error={e.registrationStart}>
            <Input id="registrationStart" name="registrationStart" type="datetime-local" defaultValue={val("registrationStart", localTimes.start)} />
          </Field>
          <Field label="Bis" htmlFor="registrationEnd" error={e.registrationEnd}>
            <Input id="registrationEnd" name="registrationEnd" type="datetime-local" defaultValue={val("registrationEnd", localTimes.end)} />
          </Field>
        </div>
      </fieldset>
      <Checkbox
        name="active"
        label="Aktives Schuljahr"
        hint="Neue Module, Dashboards und Anmeldungen beziehen sich auf das aktive Schuljahr. Ältere bleiben als Historie erhalten."
        defaultChecked={v.active ? v.active === "on" : (year?.active ?? true)}
      />
      <SubmitButton pendingText="Speichern …">{year ? "Speichern" : "Schuljahr anlegen"}</SubmitButton>
    </form>
  );
}
