"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { Module, Schedule } from "@/db/schema";
import { categoryLabel, type CategoryOption } from "@/lib/categories";
import { createModuleAction, updateModuleAction } from "@/server/module-actions";
import { suggestIcon } from "@/lib/icons";
import { IconPicker } from "@/components/app/icon-picker";
import { KIND_LABELS, MODULE_KINDS } from "@/lib/module-kinds";
import { PeriodTimeFields } from "@/components/app/period-time-fields";
import { FormMessage } from "@/components/app/form-message";
import { utcToZoned } from "@/lib/time";
import { GRADES, parseGrades } from "@/lib/classes";
import { defaultRegistrationWindow } from "@/lib/rules";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { TeacherPicker } from "@/components/app/teacher-picker";
import { LocationPicker } from "@/components/app/location-picker";
import type { Room } from "@/lib/locations";
import { SubmitButton } from "@/components/ui/submit-button";
import { buttonVariants } from "@/components/ui/button";

function toLocalInput(ms: number | null | undefined): string {
  if (ms == null) return "";
  const { day, time } = utcToZoned(new Date(ms));
  return `${day}T${time}`;
}

/** Vorschlag für den Anmeldezeitraum als Werte für datetime-local. */
function suggestedWindow(startDate: string): { from: string; until: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return { from: "", until: "" };
  const w = defaultRegistrationWindow(startDate);
  return { from: `${w.from}T00:00`, until: `${w.until}T23:59` };
}

const SCHEDULE_LABELS: Record<Schedule, string> = {
  ONCE: "Einmalig",
  WEEKLY: "Wöchentlich",
  CUSTOM: "Individuelle Termine",
};

type Teacher = { id: string; name: string };

/**
 * `teachers`: alle möglichen Lehrpersonen. `canChooseTeacher`: Admins wählen frei; eine Lehrperson
 * ist bei ihren Modulen immer selbst dabei und kann weitere dazuwählen.
 */
export function ModuleForm({
  module,
  coTeacherIds = [],
  rooms,
  teachers,
  categories,
  canChooseTeacher,
  selfId,
  defaultStart,
}: {
  module?: Module;
  /** Vorschlag für den Beginn eines neuen Moduls (nächster Dienstag oder Freitag) */
  /** Weitere verantwortliche Lehrpersonen des Moduls (beim Bearbeiten) */
  coTeacherIds?: string[];
  rooms: Room[];
  /** Vorschlag für den Beginn eines neuen Moduls (nächster Freitag, der übliche Wahlmodul-Tag) */
  defaultStart?: string;
  teachers: Teacher[];
  categories: CategoryOption[];
  canChooseTeacher: boolean;
  selfId: string;
}) {
  // Eine inzwischen gelöschte Kategorie bleibt beim Bearbeiten wählbar, bis sie geändert wird.
  const options = module && !categories.some((c) => c.key === module.category)
    ? [...categories, { key: module.category, label: categoryLabel(categories, module.category), highlight: false, icon: "sparkles", color: "slate" }]
    : categories;
  const [state, action] = useActionState(module ? updateModuleAction : createModuleAction, {});
  const e = state.errors ?? {};
  const v = state.values ?? {};
  const val = (k: string, fallback?: string | number | null) => v[k] ?? (fallback == null ? "" : String(fallback));
  const [schedule, setSchedule] = useState<Schedule>((v.schedule as Schedule) ?? module?.schedule ?? "WEEKLY");
  // Für die Icon-Vorschau: Titel (passendes Icon) und Kategorie (Farbe, Ersatz-Icon)
  const [title, setTitle] = useState(val("title", module?.title));
  const [categoryKey, setCategoryKey] = useState(val("category", module?.category ?? (options.find((c) => c.key === "SONSTIGES") ?? options[0])?.key));
  const cat = options.find((c) => c.key === categoryKey);
  // Klassenstufen: leer gespeichert = alle angehakt
  const [grades, setGrades] = useState<number[]>(() => {
    const saved = v.grades !== undefined ? v.grades.split(",").map(Number) : parseGrades(module?.grades);
    return v.grades !== undefined ? saved : saved.length ? saved : [...GRADES];
  });
  // Beginn und Anmeldezeitraum: Solange der Zeitraum nicht von Hand geändert wurde, folgt er dem Beginn.
  const [startDate, setStartDate] = useState(val("startDate", module?.startDate ?? defaultStart));
  const [reg, setReg] = useState(() => {
    const from = val("registrationStart", toLocalInput(module?.registrationStart));
    const until = val("registrationEnd", toLocalInput(module?.registrationEnd));
    return from || until ? { from, until, touched: true } : { ...suggestedWindow(startDate), touched: false };
  });
  const changeStart = (day: string) => {
    setStartDate(day);
    if (!reg.touched && /^\d{4}-\d{2}-\d{2}$/.test(day)) setReg({ ...suggestedWindow(day), touched: false });
  };
  const toggleGrade = (g: number, on: boolean) => setGrades((list) => (on ? [...list, g].sort() : list.filter((x) => x !== g)));

  return (
    <form action={action} className="space-y-6" noValidate>
      <FormMessage state={state} />
      {module && <input type="hidden" name="id" value={module.id} />}

      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Beschreibung</h2>
        <Field label="Titel" htmlFor="title" error={e.title}>
          <Input id="title" name="title" defaultValue={val("title", module?.title)} onChange={(ev) => setTitle(ev.target.value)} required />
        </Field>
        <Field label="Beschreibung" htmlFor="description" error={e.description}>
          <Textarea id="description" name="description" rows={4} defaultValue={val("description", module?.description)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategorie" htmlFor="category" error={e.category} hint="Hilft Schülern beim Filtern, z. B. nach Nachhilfe.">
            <Select id="category" name="category" value={categoryKey} onChange={(ev) => setCategoryKey(ev.target.value)}>
              {options.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Icon" htmlFor="icon" hint="Erscheint in der Modulliste und auf der Übersicht. Die Farbe kommt von der Kategorie.">
            <IconPicker
              id="icon"
              defaultIcon={val("icon", module?.icon)}
              color={cat?.color}
              auto={suggestIcon(title) ?? cat?.icon ?? "sparkles"}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field
              label="Verantwortliche Lehrpersonen"
              htmlFor="teacherIds"
              error={e.teacherIds}
              hint="Eine oder mehrere. Alle Gewählten haben dieselben Rechte für dieses Modul."
            >
              <TeacherPicker
                id="teacherIds"
                teachers={teachers}
                defaultIds={v.teacherIds !== undefined ? v.teacherIds.split(",").filter(Boolean) : module ? [module.teacherId, ...coTeacherIds] : []}
                locked={canChooseTeacher ? undefined : selfId}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Ort" htmlFor="location">
              <LocationPicker id="location" rooms={rooms} defaultValue={v.location ?? module?.location} error={e.location} />
            </Field>
          </div>
          <Field label="Externer Partner (optional)" htmlFor="partner" error={e.partner} hint="z. B. Rotes Kreuz. Leer = schulintern.">
            <Input id="partner" name="partner" defaultValue={val("partner", module?.partner)} />
          </Field>
          <Field label="Kontakt" htmlFor="contact" error={e.contact} hint="E-Mail oder Telefon für Rückfragen">
            <Input id="contact" name="contact" defaultValue={val("contact", module?.contact)} />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Zeitraum</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Beginn" htmlFor="startDate" error={e.startDate} hint="Datum des ersten Termins, meist ein Dienstag oder Freitag">
            <Input id="startDate" name="startDate" type="date" value={startDate} onChange={(ev) => changeStart(ev.target.value)} required />
          </Field>
          <Field label="Ende" htmlFor="endDate" error={e.endDate} hint="Spätestens an diesem Tag ist der letzte Termin">
            <Input id="endDate" name="endDate" type="date" defaultValue={val("endDate", module?.endDate)} required />
          </Field>
          <Field label="Rhythmus" htmlFor="schedule" error={e.schedule} hint="Wie oft das Modul stattfindet">
            <Select id="schedule" name="schedule" value={schedule} onChange={(ev) => setSchedule(ev.target.value as Schedule)}>
              {(Object.keys(SCHEDULE_LABELS) as Schedule[]).map((s) => (
                <option key={s} value={s}>
                  {SCHEDULE_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Art des Moduls</h2>
          <p className="text-xs text-muted-foreground">
            Jeder Schüler hat pro Woche 1 Einheit Soziales und 4 Einheiten Fachspezifisches (ein Modul mit 4 oder zwei mit je 2 Einheiten).
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Art des Moduls">
          {MODULE_KINDS.map((k) => (
            <label
              key={k}
              className="flex cursor-pointer items-center gap-2 rounded-full bg-foreground/[0.05] px-4 py-2 text-sm has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
            >
              <input type="radio" name="kind" value={k} className="size-4 accent-[hsl(var(--primary))]" defaultChecked={val("kind", module?.kind ?? "FACH") === k} />
              {KIND_LABELS[k]}
            </label>
          ))}
        </div>
        {e.kind && <p className="text-xs text-danger">{e.kind}</p>}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Für welche Klassen?</h2>
          <p className="text-xs text-muted-foreground">
            Nur Schüler der angehakten Klassenstufen sehen das Modul und können sich anmelden, z. B. Maturavorbereitung nur für die 5. Klasse.
          </p>
        </div>
        <input type="hidden" name="grades" value={grades.join(",")} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Klassenstufen">
          {GRADES.map((g) => (
            <label
              key={g}
              className="flex cursor-pointer items-center gap-2 rounded-full bg-foreground/[0.05] px-4 py-2 text-sm has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
            >
              <input
                type="checkbox"
                className="size-4 accent-[hsl(var(--primary))]"
                checked={grades.includes(g)}
                onChange={(ev) => toggleGrade(g, ev.target.checked)}
              />
              {g}. Klasse
            </label>
          ))}
        </div>
        {e.grades ? (
          <p className="text-xs text-danger">{e.grades}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {grades.length === GRADES.length ? "Für alle Klassen." : grades.length ? `Nur für die ${grades.map((g) => `${g}.`).join(" und ")} Klasse.` : ""}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Anzahl Schüler</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mindestanzahl Schüler" htmlFor="minParticipants" error={e.minParticipants} hint="So viele Anmeldungen braucht das Modul.">
            <Input id="minParticipants" name="minParticipants" type="number" min={1} defaultValue={val("minParticipants", module?.minParticipants ?? 6)} />
          </Field>
          <Field label="Höchstanzahl Schüler" htmlFor="maxParticipants" error={e.maxParticipants} hint="Danach ist das Modul voll.">
            <Input id="maxParticipants" name="maxParticipants" type="number" min={1} defaultValue={val("maxParticipants", module?.maxParticipants ?? 36)} />
          </Field>
          <Field label="Kosten in € (optional)" htmlFor="cost" error={e.cost}>
            <Input
              id="cost"
              name="cost"
              inputMode="decimal"
              defaultValue={val("cost", module?.costCents != null ? (module.costCents / 100).toFixed(2).replace(".", ",") : "")}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Anmeldezeitraum</h2>
          <p className="text-xs text-muted-foreground">
            Schüler melden sich in diesem Zeitraum verbindlich für das ganze Semester an, meist 1–2 Wochen vor dem Beginn. Vorschlag: 2 Wochen
            vor dem Beginn bis zum Vortag.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Anmeldung ab" htmlFor="registrationStart" error={e.registrationStart}>
            <Input
              id="registrationStart"
              name="registrationStart"
              type="datetime-local"
              value={reg.from}
              onChange={(ev) => setReg({ ...reg, from: ev.target.value, touched: true })}
              required
            />
          </Field>
          <Field label="Anmeldung bis" htmlFor="registrationEnd" error={e.registrationEnd}>
            <Input
              id="registrationEnd"
              name="registrationEnd"
              type="datetime-local"
              value={reg.until}
              onChange={(ev) => setReg({ ...reg, until: ev.target.value, touched: true })}
              required
            />
          </Field>
        </div>
      </section>

      {!module && (
        <section className="space-y-4 rounded-[18px] bg-foreground/[0.04] p-4">
          <div>
            <h2 className="text-sm font-semibold">Termine erzeugen</h2>
            <p className="text-xs text-muted-foreground">
              {schedule === "ONCE" && "Ein Termin am Tag des Beginns."}
              {schedule === "WEEKLY" && "Jede Woche am Wochentag des Beginns, bis zum Ende (höchstens 60 Termine)."}
              {schedule === "CUSTOM" && "Ein Termin pro angegebenem Datum."} Einzelne Termine lassen sich danach hinzufügen oder löschen.
            </p>
          </div>
          <PeriodTimeFields defaultFrom={val("time", "09:50")} defaultTo={val("endTime", "14:00")} errors={{ time: e.time, endTime: e.endTime }} />
          {schedule === "CUSTOM" && (
            <Field label="Daten" htmlFor="dates" error={e.dates} hint="Ein Datum pro Zeile, z. B. 06.10.2026 oder 2026-10-06">
              <Textarea id="dates" name="dates" rows={4} defaultValue={val("dates")} className="font-mono text-xs" />
            </Field>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Speichern …">{module ? "Speichern" : "Modul anlegen"}</SubmitButton>
        <Link href={module ? `/module/${module.id}` : "/dashboard"} className={buttonVariants({ variant: "ghost" })}>
          Abbrechen
        </Link>
      </div>
    </form>
  );
}
