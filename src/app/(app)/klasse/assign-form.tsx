"use client";

import { useActionState, useEffect } from "react";
import { classEnrollAction } from "@/server/class-actions";
import { toast } from "@/components/app/toast";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * Klassenvorstand teilt einen Schüler, der sich nicht angemeldet hat, einem freien Modul zu.
 * Nach dem Eintragen verschwindet die Zeile; die Bestätigung kommt deshalb als Toast.
 */
export function AssignForm({ studentId, name, modules }: { studentId: string; name: string; modules: { id: string; label: string }[] }) {
  const [state, action] = useActionState(classEnrollAction, {});
  useEffect(() => {
    if (state.ok && state.message) toast(state.message);
  }, [state]);
  if (!modules.length) return <span className="text-xs text-muted-foreground">Kein Modul mit freien Plätzen</span>;
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="studentId" value={studentId} />
      <div className="flex gap-2">
        <Select name="moduleId" aria-label={`Modul für ${name}`} defaultValue="" className="min-w-0 flex-1">
          <option value="">Freies Modul wählen …</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </Select>
        <SubmitButton size="sm" variant="secondary">
          Einteilen
        </SubmitButton>
      </div>
      {state.errors?.moduleId && <p className="text-xs text-danger">{state.errors.moduleId}</p>}
      {!state.ok && state.message && <p className="text-xs text-muted-foreground">{state.message}</p>}
    </form>
  );
}
