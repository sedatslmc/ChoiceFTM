"use client";

import { useActionState, useState } from "react";
import { saveAttendanceAction } from "@/server/module-actions";
import { FormMessage } from "@/components/app/form-message";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

type Row = { id: string; name: string; className: string | null; present: boolean | null };

/** Anwesenheit eines Termins: pro Teilnehmer nur "Anwesend" oder "Abwesend". */
export function AttendanceForm({ sessionId, rows }: { sessionId: string; rows: Row[] }) {
  const [state, action] = useActionState(saveAttendanceAction, {});
  const [values, setValues] = useState<Record<string, "1" | "0" | undefined>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, r.present === null ? undefined : r.present ? "1" : "0"])),
  );
  const set = (id: string, v: "1" | "0") => setValues((s) => ({ ...s, [id]: v }));
  const open = rows.filter((r) => !values[r.id]).length;

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{open ? `${open} noch nicht erfasst` : "Alle erfasst"}</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => setValues(Object.fromEntries(rows.map((r) => [r.id, "1"])))}>
          Alle anwesend
        </Button>
      </div>
      <ul className="glass divide-y divide-foreground/[0.06] rounded-2xl">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
            <span className="min-w-0">
              <span className="block truncate font-medium sm:inline">{r.name}</span>
              {r.className && <span className="text-xs text-muted-foreground sm:ml-2">{r.className}</span>}
            </span>
            <fieldset className="flex shrink-0 gap-1" aria-label={`Anwesenheit ${r.name}`}>
              {(["1", "0"] as const).map((v) => (
                <label
                  key={v}
                  className={cn(
                    "cursor-pointer select-none rounded-lg border px-2 py-1.5 text-sm font-medium transition-colors sm:px-3",
                    values[r.id] === v
                      ? v === "1"
                        ? "border-success bg-success-soft text-success"
                        : "border-danger bg-danger-soft text-danger"
                      : "text-muted-foreground hover:bg-foreground/[0.06]",
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`p:${r.id}`}
                    value={v}
                    checked={values[r.id] === v}
                    onChange={() => set(r.id, v)}
                  />
                  {v === "1" ? "Anwesend" : "Abwesend"}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      <SubmitButton pendingText="Speichern …">Anwesenheit speichern</SubmitButton>
    </form>
  );
}
