"use client";

import { useState } from "react";
import { PERIODS, periodLabel, periodRange, periodsOf } from "@/lib/periods";
import { cn } from "@/lib/utils";
import { Field, Input, Select } from "@/components/ui/input";

/**
 * Zeit eines Termins: normalerweise Schulstunden („3. bis 7. Stunde“), für externe Module eine
 * eigene Uhrzeit. Sendet in beiden Fällen die Felder `time` und `endTime` (HH:MM) wie bisher.
 */
export function PeriodTimeFields({
  defaultFrom,
  defaultTo,
  errors = {},
  compact = false,
}: {
  defaultFrom: string;
  defaultTo: string;
  errors?: { time?: string; endTime?: string };
  /** Einzeilig (Termin hinzufügen) statt mit Hinweisen */
  compact?: boolean;
}) {
  const fits = periodsOf(defaultFrom, defaultTo);
  const [mode, setMode] = useState<"stunden" | "uhrzeit">(fits ? "stunden" : "uhrzeit");
  const [first, setFirst] = useState(fits?.first ?? 3);
  const [last, setLast] = useState(fits?.last ?? 7);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const range = periodRange(first, Math.max(first, last));

  const toggle = (
    <div className="inline-flex gap-0.5 rounded-full bg-foreground/[0.06] p-0.5 text-xs" role="radiogroup" aria-label="Zeitangabe">
      {(
        [
          ["stunden", "Schulstunden"],
          ["uhrzeit", "Eigene Uhrzeit (extern)"],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={mode === key}
          onClick={() => {
            if (key === "uhrzeit" && mode === "stunden" && range) {
              setFrom(range.time);
              setTo(range.endTime);
            }
            setMode(key);
          }}
          className={cn(
            "rounded-full px-3 py-1 font-medium transition-colors",
            mode === key ? "bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/[0.14]" : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className={cn("space-y-3", compact && "col-span-full")}>
      {toggle}
      {mode === "stunden" ? (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <input type="hidden" name="time" value={range?.time ?? ""} />
          <input type="hidden" name="endTime" value={range?.endTime ?? ""} />
          <Field label="Von" htmlFor="periodFirst" error={errors.time}>
            <Select
              id="periodFirst"
              value={first}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFirst(v);
                if (last < v) setLast(v);
              }}
            >
              {PERIODS.map((p) => (
                <option key={p.n} value={p.n}>
                  {p.n}. Stunde ({p.from})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bis" htmlFor="periodLast" error={errors.endTime}>
            <Select id="periodLast" value={Math.max(first, last)} onChange={(e) => setLast(Number(e.target.value))}>
              {PERIODS.filter((p) => p.n >= first).map((p) => (
                <option key={p.n} value={p.n}>
                  {p.n}. Stunde (bis {p.to})
                </option>
              ))}
            </Select>
          </Field>
          {range && !compact && (
            <p className="col-span-2 text-xs text-muted-foreground">
              {periodLabel(first, Math.max(first, last))}: {range.time} bis {range.endTime} Uhr, {Math.max(first, last) - first + 1 === 1 ? "1 Einheit" : `${Math.max(first, last) - first + 1} Einheiten`} à 50 Minuten.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label="Von" htmlFor="time" error={errors.time} hint={compact ? undefined : "Uhrzeit Beginn"}>
            <Input id="time" name="time" type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} required />
          </Field>
          <Field label="Bis" htmlFor="endTime" error={errors.endTime} hint={compact ? undefined : "Uhrzeit Ende"}>
            <Input id="endTime" name="endTime" type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} required />
          </Field>
        </div>
      )}
    </div>
  );
}
