"use client";

import { useActionState, useEffect, useState } from "react";
import { assignClassAction } from "@/server/admin-actions";
import { FormMessage } from "@/components/app/form-message";
import { toast } from "@/components/app/toast";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";

type Candidate = { id: string; name: string; className: string | null };

/** Schüler auswählen (Häkchen) und der Klasse zuteilen. Ohne Klasse stehen oben. */
export function AssignForm({ yearId, klasse, candidates }: { yearId: string; klasse: string; candidates: Candidate[] }) {
  const [state, action] = useActionState(assignClassAction, {});
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (state.ok && state.message) {
      toast(state.message);
      setPicked(new Set());
    }
  }, [state]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = candidates.filter((c) => words.every((w) => `${c.name} ${c.className ?? "ohne klasse"}`.toLowerCase().includes(w)));
  const groups = new Map<string, Candidate[]>();
  for (const c of shown) groups.set(c.className ?? "Ohne Klasse", [...(groups.get(c.className ?? "Ohne Klasse") ?? []), c]);
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? new Set(p).add(id) : new Set([...p].filter((x) => x !== id))));

  if (!candidates.length) return <p className="text-sm text-muted-foreground">Alle Schüler sind schon in dieser Klasse.</p>;
  return (
    <form action={action} className="space-y-3">
      {!state.ok && <FormMessage state={state} />}
      <input type="hidden" name="yearId" value={yearId} />
      <input type="hidden" name="klasse" value={klasse} />
      {[...picked].map((id) => (
        <input key={id} type="hidden" name="studentId" value={id} />
      ))}
      <Input type="search" aria-label="Schüler suchen" placeholder="Suchen nach Name oder Klasse …" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="max-h-[28rem] space-y-4 overflow-y-auto pr-1">
        {[...groups].map(([name, list]) => (
          <fieldset key={name}>
            <legend className="mb-1 flex w-full items-center justify-between text-xs font-medium text-muted-foreground">
              <span>
                {name} · {list.length}
              </span>
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => setPicked((p) => new Set([...p, ...list.map((c) => c.id)]))}
              >
                alle wählen
              </button>
            </legend>
            {list.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-foreground/[0.04]">
                <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={picked.has(c.id)} onChange={(e) => toggle(c.id, e.target.checked)} />
                {c.name}
              </label>
            ))}
          </fieldset>
        ))}
        {shown.length === 0 && <p className="text-sm text-muted-foreground">Keine Treffer.</p>}
      </div>
      <SubmitButton disabled={picked.size === 0}>
        {picked.size === 0 ? "Schüler auswählen" : `${picked.size} in die ${klasse} einteilen`}
      </SubmitButton>
    </form>
  );
}
