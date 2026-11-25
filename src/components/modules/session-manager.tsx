"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CalendarPlus, RotateCcw, Trash2, X } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { addSessionAction, deleteSessionAction, toggleSessionCancelledAction } from "@/server/module-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

export type SessionRow = {
  id: string;
  day: string;
  weekday: string;
  dateLabel: string;
  timeLabel: string;
  hoursLabel: string;
  location: string | null;
  cancelled: boolean;
  past: boolean;
  hasAttendance: boolean;
};

export function SessionManager({
  moduleId,
  sessions,
  defaultTime,
  defaultHours,
  canEdit,
}: {
  moduleId: string;
  sessions: SessionRow[];
  defaultTime: string;
  defaultHours: string;
  canEdit: boolean;
}) {
  const [state, formAction] = useActionState(addSessionAction.bind(null, moduleId), {} as ActionState);
  const [rowResult, setRowResult] = useState<ActionState | null>(null);
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) setAdding(false);
  }, [state]);

  const run = (fn: () => Promise<ActionState>) => start(async () => setRowResult(await fn()));
  const message = rowResult?.message ? rowResult : state.message ? state : null;
  const upcoming = sessions.filter((s) => !s.past);
  const past = sessions.filter((s) => s.past);

  const renderRow = (s: SessionRow) => (
    <li key={s.id} className={cn("flex items-center gap-3 px-5 py-3", s.cancelled && "opacity-60")}>
      <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border bg-muted/40 py-1 text-center leading-tight">
        <span className="text-[0.65rem] font-medium uppercase text-muted-foreground">{s.weekday}</span>
        <span className="text-sm font-semibold tabular">{s.dateLabel.slice(0, 5)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium tabular", s.cancelled && "line-through")}>
          {s.dateLabel} · {s.timeLabel}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {s.hoursLabel}
          {s.location ? ` · ${s.location}` : ""}
        </p>
      </div>
      {s.cancelled && <Badge tone="danger">Abgesagt</Badge>}
      {!s.cancelled && s.hasAttendance && (
        <Badge tone="success" className="hidden sm:inline-flex">
          Erfasst
        </Badge>
      )}
      {canEdit && (
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => run(() => toggleSessionCancelledAction(s.id))}
            aria-label={s.cancelled ? "Termin wieder aufnehmen" : "Termin absagen"}
            title={s.cancelled ? "Wieder aufnehmen" : "Absagen"}
          >
            {s.cancelled ? <RotateCcw /> : <X />}
            <span className="hidden sm:inline">{s.cancelled ? "Aufnehmen" : "Absagen"}</span>
          </Button>
          {!s.hasAttendance && (
            <ConfirmButton variant="ghost" size="sm" confirmLabel="Löschen?" onConfirm={async () => setRowResult(await deleteSessionAction(s.id))} aria-label="Termin löschen" title="Löschen">
              <Trash2 />
            </ConfirmButton>
          )}
        </div>
      )}
    </li>
  );

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Termine</CardTitle>
          <CardDescription>
            {sessions.filter((s) => !s.cancelled).length} geplant
            {sessions.some((s) => s.cancelled) ? `, ${sessions.filter((s) => s.cancelled).length} abgesagt` : ""}. Abgesagte Termine zählen nicht zum Umfang.
          </CardDescription>
        </div>
        {canEdit && !adding && (
          <Button variant="secondary" size="sm" onClick={() => { setRowResult(null); setAdding(true); }}>
            <CalendarPlus /> Termin
          </Button>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {message?.message && (
          <div className="px-5 pb-3">
            <Alert tone={message.ok ? "success" : "error"}>{message.message}</Alert>
          </div>
        )}
        {adding && (
          <form ref={formRef} action={formAction} className="mx-5 mb-4 grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-[1fr_7rem_6rem]">
            <Field label="Datum" htmlFor="s-day" error={e.day}>
              <Input id="s-day" name="day" type="date" required defaultValue={state.values?.day} />
            </Field>
            <Field label="Beginn" htmlFor="s-time" error={e.time}>
              <Input id="s-time" name="time" type="time" required defaultValue={state.values?.time ?? defaultTime} />
            </Field>
            <Field label="Stunden" htmlFor="s-hours" error={e.hours}>
              <Input id="s-hours" name="hours" inputMode="decimal" required defaultValue={state.values?.hours ?? defaultHours} />
            </Field>
            <div className="sm:col-span-3">
              <Field label="Abweichender Ort (optional)" htmlFor="s-location" error={e.location}>
                <Input id="s-location" name="location" defaultValue={state.values?.location} />
              </Field>
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <SubmitButton size="sm">Hinzufügen</SubmitButton>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
                Abbrechen
              </Button>
            </div>
          </form>
        )}
        {sessions.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">Noch keine Termine. {canEdit ? "Füge Termine einzeln hinzu." : ""}</p>
        ) : (
          <>
            {upcoming.length > 0 && <ul className="divide-y border-t">{upcoming.map(renderRow)}</ul>}
            {past.length > 0 && (
              <details className="border-t" open={upcoming.length === 0}>
                <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                  Vergangene Termine ({past.length})
                </summary>
                <ul className="divide-y border-t">{past.map(renderRow)}</ul>
              </details>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
