"use client";

import { useEffect, useMemo, useState } from "react";
import { PeriodTimeFields } from "@/components/app/period-time-fields";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { parseDates } from "@/lib/rules";
import { semesterBounds, semesterDates, skippedSummary, weekdayOf, type SchoolYearDates } from "@/lib/school-calendar";
import { cn } from "@/lib/utils";

export type PlanYear = SchoolYearDates & { today: string; defaultSemester: 1 | 2 };
export type Plan = "SEMESTER" | "TERMINE";

const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const fmt = (day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "2-digit", month: "2-digit" }) =>
  new Intl.DateTimeFormat("de-AT", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/**
 * Termine eines neuen Moduls. Standard: ein ganzes Semester, jede Woche am gewählten Tag in den
 * gewählten Schulstunden; Ferien, Feiertage und schulfreie Tage werden ausgelassen. Sonderfall
 * (z. B. Erste-Hilfe-Wochenende): einzelne Daten. Meldet den ersten Termin für den Anmeldezeitraum.
 */
export function PlanFields({
  year,
  defaultWeekday,
  values,
  errors,
  onFirstDay,
}: {
  year: PlanYear;
  defaultWeekday: number;
  values: Partial<Record<string, string>>;
  errors: Partial<Record<string, string>>;
  onFirstDay: (day: string) => void;
}) {
  const [plan, setPlan] = useState<Plan>((values.plan as Plan) ?? "SEMESTER");
  const [semester, setSemester] = useState<1 | 2>(values.semester === "2" ? 2 : values.semester === "1" ? 1 : year.defaultSemester);
  const [weekday, setWeekday] = useState(values.weekday !== undefined ? Number(values.weekday) : defaultWeekday);
  const [datesText, setDatesText] = useState(values.dates ?? "");
  // Standard: bis Semesterende; nur wenn angegeben früher
  const [until, setUntil] = useState(values.until ?? "");

  const bounds = (n: 1 | 2) => semesterBounds(year, n);
  const preview = useMemo(
    () => {
      const b = bounds(semester);
      return semesterDates(until && until >= b.from && until < b.to ? { ...b, to: until } : b, weekday, year.freeDays, year.today);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [semester, weekday, until, year],
  );
  const custom = useMemo(() => [...new Set(parseDates(datesText).dates)].sort(), [datesText]);
  const first = plan === "SEMESTER" ? preview.dates[0] : custom[0];

  // Ersten Termin nach oben melden (Vorschlag für den Anmeldezeitraum)
  useEffect(() => {
    if (first) onFirstDay(first);
  }, [first, onFirstDay]);

  const choice = (key: Plan, title: string, text: string) => (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-2xl bg-foreground/[0.04] p-3 text-sm",
        "has-[:checked]:bg-primary/10 has-[:checked]:ring-1 has-[:checked]:ring-primary/30",
      )}
    >
      <input type="radio" name="plan" value={key} checked={plan === key} onChange={() => setPlan(key)} className="mt-0.5 size-4 accent-[hsl(var(--primary))]" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
    </label>
  );

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold">Wann findet das Modul statt?</h2>
        <p className="text-xs text-muted-foreground">Ferien, Feiertage und schulfreie Tage in Vorarlberg werden automatisch ausgelassen.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Planung">
        {choice("SEMESTER", "Ganzes Semester (Standard)", "Jede Woche am gleichen Tag, vom Semesterbeginn bis zum Semesterende.")}
        {choice("TERMINE", "Besondere Termine", "Einzelne Tage, z. B. ein Erste-Hilfe-Kurs an einem Wochenende.")}
      </div>

      {plan === "SEMESTER" ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,16rem)_1fr]">
            <Field label="Semester" htmlFor="semester" error={errors.semester}>
              <Select id="semester" name="semester" value={semester} onChange={(e) => setSemester(Number(e.target.value) as 1 | 2)}>
                {([1, 2] as const).map((n) => (
                  <option key={n} value={n}>
                    {n}. Semester ({fmt(bounds(n).from, { day: "2-digit", month: "2-digit" })}–{fmt(bounds(n).to, { day: "2-digit", month: "2-digit" })})
                  </option>
                ))}
              </Select>
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Wochentag</p>
              <input type="hidden" name="weekday" value={weekday} />
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Wochentag">
                {WEEKDAYS.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={weekday === i}
                    aria-label={d}
                    onClick={() => setWeekday(i)}
                    className={cn(
                      "h-9 rounded-full px-3.5 text-sm font-medium transition-colors",
                      weekday === i ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {d.slice(0, 2)}
                  </button>
                ))}
              </div>
              {errors.weekday && <p className="mt-1 text-xs text-danger">{errors.weekday}</p>}
            </div>
          </div>
          <Field
            label="Bis (optional)"
            htmlFor="until"
            className="sm:max-w-md"
            error={errors.until}
            hint={`Leer = bis Semesterende (${fmt(bounds(semester).to, { day: "2-digit", month: "2-digit", year: "numeric" })}). Nur ausfüllen, wenn das Modul früher endet.`}
          >
            <Input id="until" name="until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} min={bounds(semester).from} max={bounds(semester).to} />
          </Field>
          <PeriodTimeFields defaultFrom={values.time ?? "09:50"} defaultTo={values.endTime ?? "14:00"} errors={{ time: errors.time, endTime: errors.endTime }} />
          <div className="rounded-2xl bg-foreground/[0.04] p-3 text-sm" data-testid="plan-preview">
            {preview.dates.length ? (
              <>
                <p>
                  <strong>
                    {preview.dates.length} Termine
                  </strong>{" "}
                  jeden {WEEKDAYS[weekday]}, von {fmt(preview.dates[0]!)} bis {fmt(preview.dates.at(-1)!)}
                  {year.today > bounds(semester).from && year.today <= bounds(semester).to ? " (ab heute)" : ""}
                </p>
                {preview.skipped.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Ausgelassen: {preview.skipped.map((s) => fmt(s.day, { day: "2-digit", month: "2-digit" })).join(", ")} ({skippedSummary(preview.skipped)})
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">In diesem Semester gibt es an diesem Wochentag keinen Termin mehr.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label="Daten" htmlFor="dates" error={errors.dates} hint="Ein Datum pro Zeile, z. B. 13.03.2027 und 14.03.2027 für ein Wochenende.">
            <Textarea id="dates" name="dates" rows={3} value={datesText} onChange={(e) => setDatesText(e.target.value)} className="font-mono text-xs" />
          </Field>
          <PeriodTimeFields defaultFrom={values.time ?? "08:00"} defaultTo={values.endTime ?? "16:00"} errors={{ time: errors.time, endTime: errors.endTime }} />
          {custom.length > 0 && (
            <p className="text-sm text-muted-foreground" data-testid="plan-preview">
              {custom.length === 1 ? "1 Termin" : `${custom.length} Termine`}: {custom.map((d) => fmt(d)).join(", ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** Wochentag-Vorschlag aus einem Datum (Montag = 0, Sonntag → Montag). */
export function weekdaySuggestion(day: string): number {
  const w = weekdayOf(day);
  return w > 5 ? 0 : w;
}
