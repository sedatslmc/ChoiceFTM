"use client";

import { useActionState, useState } from "react";
import { CheckCheck } from "lucide-react";
import type { ActionState } from "@/lib/validation/common";
import { ATTENDANCE_LABELS } from "@/lib/attendance-ui";
import { saveAttendanceAction } from "@/server/attendance-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

type Status = keyof typeof ATTENDANCE_LABELS;
export type RosterEntry = { studentId: string; name: string; className: string | null; status: Status | null; enrolled: boolean };

const OPTIONS: { value: Status; short: string; active: string }[] = [
  { value: "PRESENT", short: "Anwesend", active: "border-success bg-success text-white" },
  { value: "ABSENT", short: "Abwesend", active: "border-danger bg-danger text-white" },
  { value: "EXCUSED", short: "Entschuldigt", active: "border-warning bg-warning text-white" },
];

/** Mobil optimierte Anwesenheitsliste: große Tippflächen, „Alle anwesend“ mit einem Klick. */
export function AttendanceForm({ sessionId, roster, disabled }: { sessionId: string; roster: RosterEntry[]; disabled?: boolean }) {
  const [state, action] = useActionState(saveAttendanceAction.bind(null, sessionId), {} as ActionState);
  const [values, setValues] = useState<Record<string, Status | null>>(() => Object.fromEntries(roster.map((r) => [r.studentId, r.status])));
  const set = (id: string, v: Status) => setValues((prev) => ({ ...prev, [id]: v }));
  const filled = Object.values(values).filter(Boolean).length;
  const counts = { PRESENT: 0, ABSENT: 0, EXCUSED: 0 };
  for (const v of Object.values(values)) if (v) counts[v]++;

  return (
    <form action={action} className="space-y-4">
      {state.message && <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular">
          {filled} von {roster.length} erfasst · {counts.PRESENT} anwesend · {counts.ABSENT} abwesend · {counts.EXCUSED} entschuldigt
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => setValues((prev) => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, v ?? "PRESENT"])))}
        >
          <CheckCheck /> Alle übrigen anwesend
        </Button>
      </div>
      <ul className="divide-y rounded-xl border bg-surface shadow-card">
        {roster.map((r) => (
          <li key={r.studentId} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {r.className ?? "–"}
                {!r.enrolled && " · nicht mehr zugeordnet"}
              </p>
            </div>
            <input type="hidden" name={`s:${r.studentId}`} value={values[r.studentId] ?? ""} />
            <div className="grid grid-cols-3 gap-1.5 sm:w-[22rem]" role="radiogroup" aria-label={`Anwesenheit ${r.name}`}>
              {OPTIONS.map((o) => {
                const active = values[r.studentId] === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => set(r.studentId, o.value)}
                    className={cn(
                      "h-10 rounded-lg border text-sm font-medium transition-colors disabled:opacity-50",
                      active ? o.active : "bg-surface text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {o.short}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-3 flex justify-end">
        <SubmitButton size="lg" disabled={disabled || filled === 0} className="shadow-elevated max-sm:w-full" pendingText="Wird gespeichert …">
          Anwesenheit speichern
        </SubmitButton>
      </div>
    </form>
  );
}
