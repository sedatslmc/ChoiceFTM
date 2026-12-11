"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/categories";
import { DURATIONS, type Duration } from "@/lib/module-filter";
import { cn } from "@/lib/utils";
import { Input, Select } from "@/components/ui/input";

const KEYS = ["q", "kategorie", "lehrkraft", "datum", "dauer"] as const;

/**
 * Suchleiste und Filter der Modulwahl. Änderungen landen sofort in der Adresse (?q=…&kategorie=…),
 * gefiltert wird auf dem Server. Dadurch lässt sich eine Suche auch als Link teilen.
 */
export function ModuleFilters({ teachers, counts }: { teachers: { id: string; name: string }[]; counts: { shown: number; total: number } }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (key: (typeof KEYS)[number], value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  // Freitext mit kurzer Verzögerung, damit nicht jeder Tastendruck neu lädt
  useEffect(() => () => clearTimeout(timer.current), []);
  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply("q", value.trim()), 250);
  };

  const category = params.get("kategorie") ?? "";
  const active = KEYS.some((k) => params.get(k));
  const reset = () => {
    setQ("");
    const next = new URLSearchParams(params);
    KEYS.forEach((k) => next.delete(k));
    startTransition(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };

  return (
    <form
      role="search"
      className="glass mb-6 space-y-3 rounded-[22px] p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        apply("q", q.trim());
      }}
    >
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          name="q"
          type="search"
          value={q}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Suchen: Modul, Stichwort, Ort, Lehrperson"
          aria-label="Module durchsuchen"
          className="pl-10"
        />
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Kategorie">
        {[["", "Alle"] as const, ...CATEGORIES.map((c) => [c, CATEGORY_LABELS[c]] as const)].map(([value, label]) => (
          <button
            key={value || "alle"}
            type="button"
            aria-pressed={category === value}
            onClick={() => apply("kategorie", value)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[0.8125rem] font-medium transition-colors",
              category === value ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Select name="lehrkraft" aria-label="Lehrkraft" value={params.get("lehrkraft") ?? ""} onChange={(e) => apply("lehrkraft", e.target.value)}>
          <option value="">Alle Lehrkräfte</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select name="dauer" aria-label="Dauer" value={params.get("dauer") ?? ""} onChange={(e) => apply("dauer", e.target.value)}>
          <option value="">Jede Dauer</option>
          <optgroup label="Laufzeit">
            {(["semester", "jahr"] as Duration[]).map((d) => (
              <option key={d} value={d}>
                {DURATIONS[d]}
              </option>
            ))}
          </optgroup>
          <optgroup label="Stundenumfang">
            {(["kurz", "mittel", "lang"] as Duration[]).map((d) => (
              <option key={d} value={d}>
                {DURATIONS[d]}
              </option>
            ))}
          </optgroup>
        </Select>
        <label className="relative col-span-2 block sm:col-span-1">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Termin am</span>
          <Input
            name="datum"
            type="date"
            aria-label="Termin am"
            title="Nur Module mit einem Termin an diesem Tag"
            value={params.get("datum") ?? ""}
            onChange={(e) => apply("datum", e.target.value)}
            className="pl-[5.75rem]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span aria-live="polite" className={cn("transition-opacity", pending && "opacity-50")}>
          {counts.shown === counts.total ? `${counts.total} Module` : `${counts.shown} von ${counts.total} Modulen`}
        </span>
        <span className="flex items-center gap-2">
          {active && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-primary hover:bg-primary/10">
              <X className="size-4" aria-hidden /> Filter zurücksetzen
            </button>
          )}
        </span>
      </div>
    </form>
  );
}
