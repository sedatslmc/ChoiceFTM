"use client";

import { useActionState, useEffect } from "react";
import { saveLessonsAction } from "@/server/lesson-actions";
import { FormMessage } from "@/components/app/form-message";
import { toast } from "@/components/app/toast";
import { Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/** Administration: normalen Unterricht der Klasse als Text eintragen (eine Zeile pro Block). */
export function LessonsForm({ yearId, klasse, text }: { yearId: string; klasse: string; text: string }) {
  const [state, action] = useActionState(saveLessonsAction, {});
  useEffect(() => {
    if (state.ok && state.message) toast(state.message);
  }, [state]);
  const error = state.errors?.unterricht;
  return (
    <form action={action} className="space-y-3">
      {!state.ok && !error && <FormMessage state={state} />}
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="klasse" value={klasse} />
      <Textarea
        name="unterricht"
        aria-label={`Unterricht der Klasse ${klasse}`}
        rows={12}
        className="font-mono text-sm"
        placeholder={"Mo 07:45-09:25 Mathematik (Berger)\nMo 09:40-11:20 Deutsch (Winkler)\nFr 07:45-11:20 Werkstätte (Lehrer)"}
        defaultValue={state.values?.unterricht ?? text}
        aria-invalid={error ? true : undefined}
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="alle" className="size-4 accent-[hsl(var(--primary))]" />
        Für alle Klassen dieses Schuljahres übernehmen (nur ohne Lehrpersonen)
      </label>
      <SubmitButton variant="secondary" pendingText="Speichern …">
        Unterricht speichern
      </SubmitButton>
    </form>
  );
}
