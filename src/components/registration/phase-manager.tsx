"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { CalendarPlus, Lock, Pencil, Play, Trash2 } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import type { PhaseState } from "@/lib/registration-rules";
import { PHASE_STATE_LABELS, PHASE_STATE_TONES } from "@/lib/enrollments-ui";
import { deletePhaseAction, savePhaseAction, setPhaseOpenAction } from "@/server/enrollment-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

export type PhaseRow = {
  id: string;
  name: string;
  state: PhaseState;
  opensDay: string;
  opensTime: string;
  closesDay: string;
  closesTime: string;
  label: string;
};

function PhaseForm({ schoolYearId, phase, onDone }: { schoolYearId: string; phase?: PhaseRow; onDone: () => void }) {
  const [state, action] = useActionState(savePhaseAction.bind(null, schoolYearId, phase?.id ?? null), {} as ActionState);
  const e = state.errors ?? {};
  const v = (k: keyof PhaseRow, fallback = "") => state.values?.[k] ?? (phase?.[k] as string | undefined) ?? fallback;
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="space-y-3 rounded-lg border bg-muted/30 p-4">
      {state.message && !state.ok && <Alert tone="error">{state.message}</Alert>}
      <Field label="Bezeichnung" htmlFor={`name-${phase?.id ?? "new"}`} error={e.name}>
        <Input id={`name-${phase?.id ?? "new"}`} name="name" defaultValue={v("name", "Hauptanmeldung")} />
      </Field>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field label="Beginn" htmlFor={`od-${phase?.id ?? "new"}`} error={e.opensDay}>
          <Input id={`od-${phase?.id ?? "new"}`} name="opensDay" type="date" defaultValue={v("opensDay")} />
        </Field>
        <Field label="Uhrzeit" htmlFor={`ot-${phase?.id ?? "new"}`} error={e.opensTime}>
          <Input id={`ot-${phase?.id ?? "new"}`} name="opensTime" type="time" defaultValue={v("opensTime", "08:00")} />
        </Field>
        <Field label="Ende" htmlFor={`cd-${phase?.id ?? "new"}`} error={e.closesDay}>
          <Input id={`cd-${phase?.id ?? "new"}`} name="closesDay" type="date" defaultValue={v("closesDay")} />
        </Field>
        <Field label="Uhrzeit" htmlFor={`ct-${phase?.id ?? "new"}`} error={e.closesTime}>
          <Input id={`ct-${phase?.id ?? "new"}`} name="closesTime" type="time" defaultValue={v("closesTime", "20:00")} />
        </Field>
      </div>
      <div className="flex gap-2">
        <SubmitButton size="sm">{phase ? "Speichern" : "Anlegen"}</SubmitButton>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}

export function PhaseManager({ schoolYearId, phases }: { schoolYearId: string; phases: PhaseRow[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [result, setResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionState>) => start(async () => setResult(await fn()));
  const done = () => setEditing(null);

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Anmeldephasen</CardTitle>
          <CardDescription>Während einer offenen Phase können sich Schüler anmelden. Phasen öffnen und schließen automatisch.</CardDescription>
        </div>
        {editing !== "new" && (
          <Button variant="secondary" size="sm" onClick={() => { setResult(null); setEditing("new"); }}>
            <CalendarPlus /> Phase
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {result?.message && <Alert tone={result.ok ? "success" : "error"}>{result.message}</Alert>}
        {editing === "new" && <PhaseForm schoolYearId={schoolYearId} onDone={done} />}
        {phases.length === 0 && editing !== "new" && <p className="text-sm text-muted-foreground">Noch keine Anmeldephase festgelegt.</p>}
        <ul className="space-y-3">
          {phases.map((p) =>
            editing === p.id ? (
              <li key={p.id}>
                <PhaseForm schoolYearId={schoolYearId} phase={p} onDone={done} />
              </li>
            ) : (
              <li key={p.id} className="rounded-lg border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground tabular">{p.label}</p>
                  </div>
                  <Badge tone={PHASE_STATE_TONES[p.state]} dot={p.state === "OPEN"}>
                    {PHASE_STATE_LABELS[p.state]}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {p.state === "OPEN" ? (
                    <ConfirmButton size="sm" variant="secondary" confirmLabel="Jetzt schließen?" onConfirm={async () => setResult(await setPhaseOpenAction(p.id, false))}>
                      <Lock /> Schließen
                    </ConfirmButton>
                  ) : (
                    <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setPhaseOpenAction(p.id, true))}>
                      <Play /> {p.state === "CLOSED" ? "Wieder öffnen" : "Jetzt freischalten"}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => { setResult(null); setEditing(p.id); }}>
                    <Pencil /> Bearbeiten
                  </Button>
                  <ConfirmButton size="sm" variant="ghost" confirmLabel="Löschen?" onConfirm={async () => setResult(await deletePhaseAction(p.id))} aria-label="Phase löschen">
                    <Trash2 />
                  </ConfirmButton>
                </div>
              </li>
            ),
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
