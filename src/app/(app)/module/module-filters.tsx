"use client";

import { useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import type { CategoryOption } from "@/lib/categories";
import { colorClasses, iconComponent } from "@/lib/icons";
import { DURATIONS, filterModules, hasFilter, parseModuleFilter, type Duration, type FilterableModule } from "@/lib/module-filter";
import { cn } from "@/lib/utils";
import { KIND_LABELS, MODULE_KINDS } from "@/lib/module-kinds";
import { Input, Select } from "@/components/ui/input";

const KEYS = ["q", "kategorie", "lehrkraft", "datum", "dauer", "art"] as const;
type Key = (typeof KEYS)[number];

export type FilterModule = FilterableModule & { days: string[] };

/**
 * Suchleiste und Filter der Modulwahl. Gefiltert wird direkt im Browser: Die Seite enthält alle
 * Module, nicht passende Zeilen werden ausgeblendet. Das ist sofort da, und schnelle Filterwechsel
 * können sich nicht gegenseitig überholen (früher lud jeder Wechsel die Seite vom Server neu, und
 * manchmal blieb dabei der vorige Filter stehen). Die Filter stehen trotzdem in der Adresse
 * (?q=…&kategorie=…), eine Suche lässt sich also als Link teilen.
 */
export function ModuleFilters({
  teachers,
  categories,
  modules,
  semester2,
}: {
  teachers: { id: string; name: string }[];
  categories: CategoryOption[];
  modules: FilterModule[];
  semester2: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [values, setValues] = useState(() => fromParams(params));
  const [q, setQ] = useState(values.q ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Zurück-/Vor-Taste oder ein Link mit anderen Filtern: Adresse gewinnt.
  const written = useRef(params.toString());
  if (params.toString() !== written.current) {
    written.current = params.toString();
    const next = fromParams(params);
    setValues(next);
    setQ(next.q ?? "");
  }

  const update = (next: Partial<Record<Key, string>>) => {
    const all = { ...values, ...next };
    setValues(all);
    const search = new URLSearchParams(params);
    for (const k of KEYS) {
      if (all[k]) search.set(k, all[k]!);
      else search.delete(k);
    }
    const qs = search.toString();
    written.current = qs;
    // Nur die Adresse ändern, ohne neu zu laden (Next übernimmt das in useSearchParams).
    window.history.replaceState(null, "", `${pathname}${qs ? `?${qs}` : ""}`);
  };
  const apply = (key: Key, value: string) => update({ [key]: value });

  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply("q", value.trim()), 150);
  };
  const reset = () => {
    clearTimeout(timer.current);
    setQ("");
    update(Object.fromEntries(KEYS.map((k) => [k, ""])));
  };

  const filter = parseModuleFilter(values, categories.map((c) => c.key));
  const visible = useMemo(() => {
    if (!hasFilter(filter)) return null;
    const days = new Map(modules.map((m) => [m.id, new Set(m.days)]));
    return new Set(filterModules(modules, filter, days, (day) => (day >= semester2 ? 2 : 1)).map((m) => m.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules, semester2, values]);

  const shown = visible ? visible.size : modules.length;
  const hiddenIds = visible ? modules.filter((m) => !visible.has(m.id)).map((m) => m.id) : [];
  const emptySemesters = visible
    ? ([1, 2] as const).filter((sem) => !modules.some((m) => visible.has(m.id) && (m.startDate >= semester2 ? 2 : 1) === sem))
    : [];
  const css = [
    ...hiddenIds.map((id) => `[data-mid="${id}"]`),
    ...emptySemesters.map((sem) => `[data-sem="${sem}"]`),
  ];
  const category = values.kategorie ?? "";
  const active = KEYS.some((k) => values[k]);

  return (
    <form
      role="search"
      className="glass mb-6 space-y-3 rounded-[22px] p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        apply("q", q.trim());
      }}
    >
      {/* Ausblenden per CSS: die Zeilen selbst rendert der Server */}
      <style>{(css.length ? `${css.join(",")}{display:none!important}` : "") + (visible && shown === 0 ? "[data-filter-empty]{display:block!important}" : "")}</style>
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
        {[{ key: "", label: "Alle", icon: "", color: "" }, ...categories].map(({ key: value, label, icon, color }) => {
          const Icon = icon ? iconComponent(icon) : null;
          return (
            <button
              key={value || "alle"}
              type="button"
              aria-pressed={category === value}
              onClick={() => apply("kategorie", value)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8125rem] font-medium transition-colors",
                category === value ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground",
              )}
            >
              {Icon && <Icon aria-hidden className={cn("size-3.5", category !== value && colorClasses(color).text)} />}
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select name="art" aria-label="Art" value={values.art ?? ""} onChange={(e) => apply("art", e.target.value)}>
          <option value="">Soziales und Fachspezifisch</option>
          {MODULE_KINDS.map((k) => (
            <option key={k} value={k}>
              Nur {KIND_LABELS[k]}
            </option>
          ))}
        </Select>
        <Select name="lehrkraft" aria-label="Lehrkraft" value={values.lehrkraft ?? ""} onChange={(e) => apply("lehrkraft", e.target.value)}>
          <option value="">Alle Lehrkräfte</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select name="dauer" aria-label="Dauer" value={values.dauer ?? ""} onChange={(e) => apply("dauer", e.target.value)}>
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
            value={values.datum ?? ""}
            onChange={(e) => apply("datum", e.target.value)}
            className="pl-[5.75rem]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span aria-live="polite">{shown === modules.length ? `${modules.length} Module` : `${shown} von ${modules.length} Modulen`}</span>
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

function fromParams(params: URLSearchParams | { get(k: string): string | null }): Partial<Record<Key, string>> {
  const out: Partial<Record<Key, string>> = {};
  for (const k of KEYS) {
    const v = params.get(k);
    if (v) out[k] = v;
  }
  return out;
}
