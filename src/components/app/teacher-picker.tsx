"use client";

import { useMemo, useState } from "react";
import { Lock, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

type Teacher = { id: string; name: string };

/**
 * Mehrfachauswahl der verantwortlichen Lehrpersonen. Alle Gewählten haben dieselben Rechte;
 * die zuerst gewählte gilt als Hauptverantwortliche. `locked` (die angemeldete Lehrperson)
 * bleibt immer gewählt. Abgeschickt wird ein verstecktes Feld `teacherIds` ("id1,id2").
 */
export function TeacherPicker({ id, teachers, defaultIds, locked }: { id: string; teachers: Teacher[]; defaultIds: string[]; locked?: string }) {
  const [selected, setSelected] = useState<string[]>(() => {
    const ids = defaultIds.filter((x) => teachers.some((t) => t.id === x));
    return locked && !ids.includes(locked) ? [locked, ...ids] : ids;
  });
  const [query, setQuery] = useState("");
  const byId = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const q = query.trim().toLocaleLowerCase("de");
  const shown = teachers.filter((t) => !q || t.name.toLocaleLowerCase("de").includes(q));
  const toggle = (tid: string) => {
    if (tid === locked) return;
    setSelected((list) => (list.includes(tid) ? list.filter((x) => x !== tid) : [...list, tid]));
  };

  return (
    <div className="space-y-2">
      <input type="hidden" name="teacherIds" value={selected.join(",")} />
      <ul className="flex min-h-9 flex-wrap gap-1.5" aria-label="Gewählte Lehrpersonen">
        {selected.length === 0 && <li className="py-1.5 text-sm text-muted-foreground">Noch niemand gewählt.</li>}
        {selected.map((tid) => (
          <li key={tid} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1.5 text-sm text-primary">
            {byId.get(tid)?.name ?? "Unbekannt"}
            {tid === locked ? (
              <span className="px-1 text-xs opacity-70" title="Du bist immer dabei">
                <Lock className="inline size-3" /> du
              </span>
            ) : (
              <button type="button" onClick={() => toggle(tid)} className="rounded-full p-0.5 hover:bg-primary/15" aria-label={`${byId.get(tid)?.name} entfernen`}>
                <X className="size-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id={id} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Lehrperson suchen …" className="pl-9" autoComplete="off" />
      </div>
      <ul className="max-h-48 overflow-y-auto rounded-2xl bg-foreground/[0.03] p-1" role="group" aria-label="Lehrpersonen">
        {shown.map((t) => (
          <li key={t.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm hover:bg-foreground/[0.05]">
              <input
                type="checkbox"
                className="size-4 accent-[hsl(var(--primary))]"
                checked={selected.includes(t.id)}
                disabled={t.id === locked}
                onChange={() => toggle(t.id)}
              />
              {t.name}
            </label>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-1.5 text-sm text-muted-foreground">Niemand gefunden.</li>}
      </ul>
    </div>
  );
}
