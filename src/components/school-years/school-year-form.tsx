"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/validation/common";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export type SchoolYearDefaults = {
  name?: string;
  startDate?: string;
  endDate?: string;
  defaultTargetHours?: number;
  weeklySupportHours?: number;
  weeklyBlock1Hours?: number;
  weeklyBlock2Hours?: number;
  supportCountsToTarget?: boolean;
  attendanceGreenMin?: number;
  attendanceYellowMin?: number;
  attendanceMinSessions?: number;
  allocationMode?: string;
  waitlistEnabled?: boolean;
  allowSelfWithdrawal?: boolean;
};

const DEFAULTS: Required<SchoolYearDefaults> = {
  name: "",
  startDate: "",
  endDate: "",
  defaultTargetHours: 175,
  weeklySupportHours: 1,
  weeklyBlock1Hours: 2,
  weeklyBlock2Hours: 2,
  supportCountsToTarget: true,
  attendanceGreenMin: 80,
  attendanceYellowMin: 60,
  attendanceMinSessions: 3,
  allocationMode: "FIRST_COME_FIRST_SERVED",
  waitlistEnabled: true,
  allowSelfWithdrawal: false,
};

export function SchoolYearForm({
  action,
  defaults = {},
  mode,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  defaults?: SchoolYearDefaults;
  mode: "create" | "edit";
}) {
  const [state, formAction] = useActionState(action, {});
  const e = state.errors ?? {};
  const d = { ...DEFAULTS, ...defaults };
  const v = (k: keyof SchoolYearDefaults) => state.values?.[k] ?? String(d[k]);
  // Checkboxen: nach einem Fehler gilt die letzte Eingabe (fehlend = nicht angehakt).
  const c = (k: keyof SchoolYearDefaults) => (state.values ? state.values[k] === "on" : Boolean(d[k]));
  const formKey = state.values ? JSON.stringify(state.values) : "initial";

  return (
    <form action={formAction} noValidate key={formKey}>
      <div className="space-y-6">
        {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Allgemein</CardTitle>
            <CardDescription>Bezeichnung, Zeitraum und Stundenziel pro Schüler.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Bezeichnung" htmlFor="name" error={e.name} hint="z. B. 2026/27">
              <Input id="name" name="name" defaultValue={v("name")} placeholder="2026/27" aria-invalid={!!e.name} />
            </Field>
            <Field label="Stundenziel pro Schüler (Stunden)" htmlFor="defaultTargetHours" error={e.defaultTargetHours} hint="Standard: 175 Stunden. Einzelne Schüler können abweichen.">
              <Input id="defaultTargetHours" name="defaultTargetHours" type="number" min={1} inputMode="numeric" defaultValue={v("defaultTargetHours")} aria-invalid={!!e.defaultTargetHours} />
            </Field>
            <Field label="Beginn" htmlFor="startDate" error={e.startDate}>
              <Input id="startDate" name="startDate" type="date" defaultValue={v("startDate")} aria-invalid={!!e.startDate} />
            </Field>
            <Field label="Ende" htmlFor="endDate" error={e.endDate}>
              <Input id="endDate" name="endDate" type="date" defaultValue={v("endDate")} aria-invalid={!!e.endDate} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stundenmodell</CardTitle>
            <CardDescription>Organisatorisches Grundmodell in Wochenstunden (1 Förderstunde + 2 × 2 Stunden Wahlmodule).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <Field label="Förderstunde" htmlFor="weeklySupportHours" error={e.weeklySupportHours}>
                <Input id="weeklySupportHours" name="weeklySupportHours" type="number" min={0} inputMode="numeric" defaultValue={v("weeklySupportHours")} />
              </Field>
              <Field label="Block 1" htmlFor="weeklyBlock1Hours" error={e.weeklyBlock1Hours}>
                <Input id="weeklyBlock1Hours" name="weeklyBlock1Hours" type="number" min={0} inputMode="numeric" defaultValue={v("weeklyBlock1Hours")} />
              </Field>
              <Field label="Block 2" htmlFor="weeklyBlock2Hours" error={e.weeklyBlock2Hours}>
                <Input id="weeklyBlock2Hours" name="weeklyBlock2Hours" type="number" min={0} inputMode="numeric" defaultValue={v("weeklyBlock2Hours")} />
              </Field>
            </div>
            <Checkbox
              name="supportCountsToTarget"
              label="Förderstunde auf das Jahresziel anrechnen"
              hint="Wenn deaktiviert, werden Stunden aus Förderangeboten erfasst, zählen aber nicht zum Stundenziel."
              defaultChecked={c("supportCountsToTarget")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ampelsystem Anwesenheit</CardTitle>
            <CardDescription>Grenzwerte für die Teilnahmequote in Prozent.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Grün ab (%)" htmlFor="attendanceGreenMin" error={e.attendanceGreenMin}>
              <Input id="attendanceGreenMin" name="attendanceGreenMin" type="number" min={1} max={100} inputMode="numeric" defaultValue={v("attendanceGreenMin")} />
            </Field>
            <Field label="Gelb ab (%)" htmlFor="attendanceYellowMin" error={e.attendanceYellowMin} hint="Darunter: Rot">
              <Input id="attendanceYellowMin" name="attendanceYellowMin" type="number" min={0} max={100} inputMode="numeric" defaultValue={v("attendanceYellowMin")} />
            </Field>
            <Field label="Grau bis Termin Nr." htmlFor="attendanceMinSessions" error={e.attendanceMinSessions} hint="Vorher keine aussagekräftige Ampel">
              <Input id="attendanceMinSessions" name="attendanceMinSessions" type="number" min={1} inputMode="numeric" defaultValue={v("attendanceMinSessions")} />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Anmeldung und Zuteilung</CardTitle>
            <CardDescription>Gilt ab Phase 3 für die Modulanmeldung.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label="Zuteilung" htmlFor="allocationMode" className="sm:max-w-sm">
              <Select id="allocationMode" name="allocationMode" defaultValue={v("allocationMode")}>
                <option value="FIRST_COME_FIRST_SERVED">First come, first served (mit Kapazitätskontrolle)</option>
                <option value="ADMIN_ONLY">Nur durch die Administration</option>
              </Select>
            </Field>
            <Checkbox name="waitlistEnabled" label="Warteliste anbieten" hint="Bei vollem Modul können sich Schüler auf die Warteliste setzen." defaultChecked={c("waitlistEnabled")} />
            <Checkbox name="allowSelfWithdrawal" label="Selbstständige Abmeldung erlauben" hint="Nur während der offenen Anmeldephase." defaultChecked={c("allowSelfWithdrawal")} />
          </CardContent>
          <CardFooter>
            <SubmitButton pendingText="Wird gespeichert …">{mode === "create" ? "Schuljahr anlegen" : "Änderungen speichern"}</SubmitButton>
          </CardFooter>
        </Card>
      </div>
    </form>
  );
}
