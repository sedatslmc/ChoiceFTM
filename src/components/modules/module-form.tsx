"use client";

import { useActionState, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { PARTICIPANT_DEFAULTS } from "@/lib/validation/modules";
import { MODULE_BLOCK_LABELS, MODULE_KIND_LABELS, MODULE_STATUS_LABELS } from "@/lib/modules-ui";
import { SCHEDULE_LABELS, type ScheduleType } from "@/lib/services/schedule";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

export type ModuleFormDefaults = {
  schoolYearId?: string;
  title?: string;
  description?: string;
  categoryId?: string | null;
  providerId?: string | null;
  kind?: string;
  block?: string;
  scheduleType?: ScheduleType;
  startDate?: string;
  endDate?: string | null;
  startTime?: string;
  sessionHours?: string;
  location?: string;
  minParticipants?: number;
  maxParticipants?: number;
  minParticipantsException?: boolean;
  contact?: string | null;
  cost?: string;
  successMinAttendance?: number;
  status?: string;
  supervisorIds?: string[];
  leadSupervisorId?: string;
};

type Option = { id: string; name: string };
type Candidate = { id: string; firstName: string; lastName: string; isExternal: boolean | null; providerName: string | null };

export function ModuleForm({
  action,
  mode,
  isAdmin,
  defaults = {},
  schoolYears,
  categories,
  providers,
  candidates,
  hasSessions,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  mode: "create" | "edit";
  isAdmin: boolean;
  defaults?: ModuleFormDefaults;
  schoolYears: Option[];
  categories: Option[];
  providers: Option[];
  candidates: Candidate[];
  hasSessions?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const e = state.errors ?? {};
  const v = (k: keyof ModuleFormDefaults, fallback = "") => {
    const fromState = state.values?.[k];
    if (fromState !== undefined) return fromState;
    const d = defaults[k];
    return d === null || d === undefined ? fallback : String(d);
  };

  const [scheduleType, setScheduleType] = useState<ScheduleType>((defaults.scheduleType as ScheduleType) ?? "WEEKLY");
  const [selected, setSelected] = useState<string[]>(defaults.supervisorIds ?? []);
  const [lead, setLead] = useState<string>(defaults.leadSupervisorId ?? defaults.supervisorIds?.[0] ?? "");
  const [filter, setFilter] = useState("");
  const [minValue, setMinValue] = useState(v("minParticipants", String(PARTICIPANT_DEFAULTS.min)));
  const [maxValue, setMaxValue] = useState(v("maxParticipants", "18"));

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? candidates.filter((c) => `${c.firstName} ${c.lastName} ${c.providerName ?? ""}`.toLowerCase().includes(q)) : candidates;
  }, [candidates, filter]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!next.includes(lead)) setLead(next[0] ?? "");
      return next;
    });

  const repeating = scheduleType === "WEEKLY" || scheduleType === "BIWEEKLY" || scheduleType === "MONTHLY";
  const maxNum = Number(maxValue);
  const staffHint =
    selected.length > 0 && maxNum > PARTICIPANT_DEFAULTS.studentsPerTeacher * selected.length
      ? `Orientierungswert: etwa eine betreuende Person pro ${PARTICIPANT_DEFAULTS.studentsPerTeacher} Schüler (${selected.length} Person${selected.length === 1 ? "" : "en"} → bis ${PARTICIPANT_DEFAULTS.studentsPerTeacher * selected.length}).`
      : `Ideal sind ${PARTICIPANT_DEFAULTS.idealMin}–${PARTICIPANT_DEFAULTS.idealMax} Teilnehmer, maximal ${PARTICIPANT_DEFAULTS.max} als Richtwert.`;

  return (
    <form action={formAction} noValidate className="space-y-6">
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      {Object.keys(e).length > 0 && !state.message && <Alert tone="error">Bitte die markierten Felder prüfen.</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>Angebot</CardTitle>
          <CardDescription>Was erwartet die Schüler? Diese Angaben sehen sie bei der Anmeldung.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Titel" htmlFor="title" error={e.title}>
            <Input id="title" name="title" defaultValue={v("title")} placeholder="z. B. Basketball" aria-invalid={!!e.title} />
          </Field>
          <Field label="Beschreibung" htmlFor="description" error={e.description}>
            <Textarea id="description" name="description" rows={5} defaultValue={v("description")} placeholder="Inhalte, Voraussetzungen, Mitzubringendes …" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kategorie" htmlFor="categoryId">
              <Select id="categoryId" name="categoryId" defaultValue={v("categoryId")}>
                <option value="">– keine –</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Anbieter" htmlFor="providerId">
              <Select id="providerId" name="providerId" defaultValue={v("providerId")}>
                <option value="">– keiner –</option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Art" htmlFor="kind">
              <Select id="kind" name="kind" defaultValue={v("kind", "ELECTIVE")}>
                {Object.entries(MODULE_KIND_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Block im Stundenmodell" htmlFor="block">
              <Select id="block" name="block" defaultValue={v("block", "NONE")}>
                {Object.entries(MODULE_BLOCK_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Schuljahr" htmlFor="schoolYearId" error={e.schoolYearId}>
              <Select id="schoolYearId" name="schoolYearId" defaultValue={v("schoolYearId")}>
                {schoolYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ort" htmlFor="location" error={e.location}>
              <Input id="location" name="location" defaultValue={v("location")} placeholder="z. B. Turnsaal, Raum 2.14" />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Termine und Umfang</CardTitle>
          <CardDescription>
            Aus dem Terminmodell werden die Termine automatisch erzeugt. Der Gesamtumfang ergibt sich aus der Summe der Termine.
            {mode === "edit" && hasSessions && " Änderungen am Terminmodell erzeugen die Termine neu, solange noch keine Anwesenheit erfasst ist."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Terminmodell" htmlFor="scheduleType">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(Object.keys(SCHEDULE_LABELS) as ScheduleType[]).map((t) => (
                <label
                  key={t}
                  className={cn(
                    "flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-sm font-medium transition-colors",
                    scheduleType === t ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
                  )}
                >
                  <input type="radio" name="scheduleType" value={t} checked={scheduleType === t} onChange={() => setScheduleType(t)} className="sr-only" />
                  {SCHEDULE_LABELS[t]}
                </label>
              ))}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={scheduleType === "ONCE" ? "Datum" : "Startdatum"} htmlFor="startDate" error={e.startDate}>
              <Input id="startDate" name="startDate" type="date" defaultValue={v("startDate")} aria-invalid={!!e.startDate} />
            </Field>
            <Field label="Enddatum" htmlFor="endDate" error={e.endDate} hint={repeating ? undefined : "Optional"}>
              <Input id="endDate" name="endDate" type="date" defaultValue={v("endDate")} disabled={scheduleType === "ONCE"} aria-invalid={!!e.endDate} />
            </Field>
            <Field label="Beginn (Uhrzeit)" htmlFor="startTime" error={e.startTime}>
              <Input id="startTime" name="startTime" type="time" defaultValue={v("startTime", "14:00")} />
            </Field>
            <Field label="Stunden pro Termin" htmlFor="sessionHours" error={e.sessionHours}>
              <Input id="sessionHours" name="sessionHours" inputMode="decimal" defaultValue={v("sessionHours", "2")} placeholder="z. B. 1,5" aria-invalid={!!e.sessionHours} />
            </Field>
          </div>
          {scheduleType === "CUSTOM" && (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              Bei individuellen Terminen legst du nach dem Speichern jeden Termin einzeln an. Startzeit und Dauer dienen als Vorschlag.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Betreuung und Teilnehmer</CardTitle>
          <CardDescription>Eine oder mehrere verantwortliche Personen und die Kapazität des Moduls.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <Field label="Betreuer" htmlFor="supervisor-filter" error={e.supervisorIds} hint="Die hauptverantwortliche Person erscheint z. B. auf Zertifikaten.">
            <div className="rounded-lg border">
              <div className="relative border-b">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="supervisor-filter"
                  value={filter}
                  onChange={(ev) => setFilter(ev.target.value)}
                  placeholder="Lehrperson suchen …"
                  className="h-10 w-full rounded-t-lg bg-transparent pl-9 pr-3 text-sm outline-none"
                />
              </div>
              <ul className="max-h-56 divide-y overflow-y-auto">
                {filtered.map((c) => {
                  const checked = selected.includes(c.id);
                  return (
                    <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="supervisorIds"
                        value={c.id}
                        checked={checked}
                        onChange={() => toggle(c.id)}
                        id={`sup-${c.id}`}
                        className="size-4 accent-[hsl(var(--primary))]"
                      />
                      <label htmlFor={`sup-${c.id}`} className="min-w-0 flex-1 cursor-pointer">
                        <span className="font-medium">
                          {c.lastName}, {c.firstName}
                        </span>
                        {c.isExternal && <span className="text-muted-foreground"> · extern{c.providerName ? ` (${c.providerName})` : ""}</span>}
                      </label>
                      {checked && selected.length > 1 && (
                        <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <input type="radio" name="leadSupervisorId" value={c.id} checked={lead === c.id} onChange={() => setLead(c.id)} className="accent-[hsl(var(--primary))]" />
                          Hauptverantwortlich
                        </label>
                      )}
                    </li>
                  );
                })}
                {filtered.length === 0 && <li className="px-3 py-4 text-center text-sm text-muted-foreground">Keine Treffer.</li>}
              </ul>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Teilnehmerminimum" htmlFor="minParticipants" error={e.minParticipants}>
              <Input id="minParticipants" name="minParticipants" type="number" min={1} inputMode="numeric" value={minValue} onChange={(ev) => setMinValue(ev.target.value)} aria-invalid={!!e.minParticipants} />
            </Field>
            <Field label="Teilnehmermaximum" htmlFor="maxParticipants" error={e.maxParticipants}>
              <Input id="maxParticipants" name="maxParticipants" type="number" min={1} inputMode="numeric" value={maxValue} onChange={(ev) => setMaxValue(ev.target.value)} aria-invalid={!!e.maxParticipants} />
            </Field>
            <Field label="Erfolgreich ab Anwesenheit (%)" htmlFor="successMinAttendance" error={e.successMinAttendance}>
              <Input id="successMinAttendance" name="successMinAttendance" type="number" min={0} max={100} inputMode="numeric" defaultValue={v("successMinAttendance", "80")} />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">{staffHint}</p>
          {isAdmin && (
            <Checkbox
              name="minParticipantsException"
              label={`Ausnahme: weniger als ${PARTICIPANT_DEFAULTS.min} Teilnehmer zulassen`}
              hint="Nur durch die Administration."
              defaultChecked={state.values ? state.values.minParticipantsException === "on" : defaults.minParticipantsException}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Weitere Angaben</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Kontakt für Rückfragen" htmlFor="contact" error={e.contact}>
            <Input id="contact" name="contact" defaultValue={v("contact")} placeholder="E-Mail oder Telefon" />
          </Field>
          <Field label="Kostenbeitrag in € (optional)" htmlFor="cost" error={e.cost}>
            <Input id="cost" name="cost" inputMode="decimal" defaultValue={v("cost")} placeholder="z. B. 15,00" />
          </Field>
          {isAdmin && (
            <Field label="Status" htmlFor="status" hint="Neue Module von Lehrpersonen starten als Entwurf und werden von der Administration freigegeben.">
              <Select id="status" name="status" defaultValue={v("status", "DRAFT")}>
                {Object.entries(MODULE_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </CardContent>
        <CardFooter>
          <SubmitButton pendingText="Wird gespeichert …">{mode === "create" ? "Modul anlegen" : "Änderungen speichern"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
