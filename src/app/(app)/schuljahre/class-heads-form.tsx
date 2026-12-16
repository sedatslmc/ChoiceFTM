"use client";

import { useActionState } from "react";
import { saveClassHeadsAction } from "@/server/class-actions";
import { FormMessage } from "@/components/app/form-message";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/** Administration: pro Klasse eine Lehrperson als Klassenvorstand wählen. */
export function ClassHeadsForm({
  yearId,
  classes,
  teachers,
  current,
}: {
  yearId: string;
  classes: string[];
  teachers: { id: string; name: string }[];
  /** Klasse → Lehrperson-ID */
  current: Record<string, string>;
}) {
  const [state, action] = useActionState(saveClassHeadsAction, {});
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="yearId" value={yearId} />
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {classes.map((c) => (
          <label key={c} className="flex items-center gap-3 text-sm">
            <span className="w-20 shrink-0 font-medium">{c}</span>
            <Select name={`kv:${c}`} defaultValue={current[c] ?? ""} aria-label={`Klassenvorstand ${c}`}>
              <option value="">– keiner –</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </label>
        ))}
      </div>
      <SubmitButton variant="secondary" pendingText="Speichern …">
        Klassenvorstände speichern
      </SubmitButton>
    </form>
  );
}
