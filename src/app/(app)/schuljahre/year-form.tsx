"use client";

import { useActionState } from "react";
import type { SchoolYear } from "@/db/schema";
import { saveSchoolYearAction } from "@/server/admin-actions";
import { FormMessage } from "@/components/app/form-message";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";


/** `official`: Vorschlag für ein neues Schuljahr laut Bildungsministerium (Vorarlberg). */
export function YearForm({
  year,
  defaultClasses,
  official,
}: {
  year?: SchoolYear;
  defaultClasses?: string;
  official?: { name: string; startDate: string; endDate: string; semester2Start: string };
}) {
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
          <Input id="name" name="name" defaultValue={val("name", year?.name ?? official?.name)} required />
        </Field>
        <Field label="Stundenziel pro Schüler" htmlFor="targetHours" error={e.targetHours} hint="In Unterrichtsstunden zu 50 Minuten. Standard: 175 (5 pro Woche)">
          <Input id="targetHours" name="targetHours" type="number" min={1} defaultValue={val("targetHours", year?.targetHours ?? 175)} required />
        </Field>
        <Field label="Beginn" htmlFor="startDate" error={e.startDate}>
          <Input id="startDate" name="startDate" type="date" defaultValue={val("startDate", year?.startDate ?? official?.startDate)} required />
        </Field>
        <Field label="Ende" htmlFor="endDate" error={e.endDate}>
          <Input id="endDate" name="endDate" type="date" defaultValue={val("endDate", year?.endDate ?? official?.endDate)} required />
        </Field>
      </div>
      <Field
        label="Höchstens gleichzeitig gebuchte Module"
        htmlFor="maxParallelModules"
        error={e.maxParallelModules}
        hint="So viele Module, die zur selben Zeit laufen, darf sich ein Schüler selbst buchen. Eintägige Kurse zählen nicht. Lehrpersonen können trotzdem eintragen. Standard: 4"
      >
        <Input
          id="maxParallelModules"
          name="maxParallelModules"
          type="number"
          min={1}
          max={20}
          defaultValue={val("maxParallelModules", year?.maxParallelModules ?? 4)}
          className="sm:max-w-xs"
          required
        />
      </Field>
      <Field
        label="Beginn des 2. Semesters (optional)"
        htmlFor="semester2Start"
        error={e.semester2Start}
        hint="Module, die ab diesem Tag beginnen, gehören zum 2. Semester. Leer = laut Bildungsministerium der Montag nach den Semesterferien."
      >
        <Input id="semester2Start" name="semester2Start" type="date" defaultValue={val("semester2Start", year ? (year.semester2Start ?? undefined) : official?.semester2Start)} className="sm:max-w-xs" />
      </Field>
      <Field
        label="Klassen"
        htmlFor="classes"
        error={e.classes}
        hint="Nur 3. bis 5. Jahrgang mit je höchstens 5 Klassen, eine pro Zeile, z. B. 3aWF … 3eWF, 4aWF … 5eWF. Die Zahl am Anfang ist der Jahrgang. Schüler wählen ihre Klasse bei der Registrierung aus dieser Liste."
      >
        <Textarea id="classes" name="classes" rows={8} defaultValue={val("classes", year ? (year.classes ?? undefined) : defaultClasses)} className="font-mono text-xs" />
      </Field>
      <Field
        label="Weitere schulfreie Tage (optional)"
        htmlFor="freeDays"
        error={e.freeDays}
        hint="Ferien und Feiertage in Vorarlberg sind schon hinterlegt. Hier z. B. schulautonome Tage, einer pro Zeile: „30.11.2026 Schulautonom“ oder „12.04.2027 - 13.04.2027 Skitage“. An diesen Tagen werden keine Modultermine geplant."
      >
        <Textarea id="freeDays" name="freeDays" rows={4} defaultValue={val("freeDays", year?.freeDays ?? undefined)} className="font-mono text-xs" />
      </Field>
      <Checkbox
        name="active"
        label="Aktives Schuljahr"
        hint="Neue Module und die Übersichten beziehen sich auf das aktive Schuljahr. Ältere bleiben als Historie erhalten."
        defaultChecked={v.active ? v.active === "on" : (year?.active ?? true)}
      />
      <SubmitButton pendingText="Speichern …">{year ? "Speichern" : "Schuljahr anlegen"}</SubmitButton>
    </form>
  );
}
