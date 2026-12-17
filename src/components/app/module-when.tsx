import { CalendarClock } from "lucide-react";
import { coveredPeriods, timeText, WEEKDAY_SHORT, weekdayText, type Rhythm } from "@/lib/rhythm";
import { schoolDayDiff } from "@/lib/time";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { PeriodTrack } from "./period-track";

const fmtNext = new Intl.DateTimeFormat("de-AT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Vienna" });

function inDays(n: number): string {
  return n <= 0 ? "heute" : n === 1 ? "morgen" : `in ${n} Tagen`;
}

/**
 * „Wann ist das Modul?“ auf einen Blick: Wochentag(e), Schulstunden als Leiste und der nächste
 * Termin. Ersetzt den Stundenplan: Module finden ohnehin nur an ein, zwei Tagen statt.
 */
export function ModuleWhen({ rhythm, hsl, location, today }: { rhythm: Rhythm; hsl: string; location?: string; today: string }) {
  const covered = rhythm.periods ?? coveredPeriods(rhythm.time, rhythm.endTime);
  const days = rhythm.weekdays.some((d) => d === 5) ? 6 : 5;
  const title = weekdayText(rhythm);
  return (
    <Card data-testid="module-when" style={{ "--cat": hsl } as React.CSSProperties}>
      <CardContent className="space-y-5 pt-5 sm:pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--cat)/0.15)] text-[hsl(var(--cat))]">
              <CalendarClock className="size-5" aria-hidden />
            </span>
            <div>
              <p className="text-xl font-semibold leading-tight">{title.charAt(0).toUpperCase() + title.slice(1)}</p>
              <p className="tabular text-sm text-muted-foreground">
                {timeText(rhythm)}
                {location ? ` · ${location}` : ""}
              </p>
            </div>
          </div>
          <div className="flex gap-1" aria-label="Wochentage">
            {WEEKDAY_SHORT.slice(0, days).map((d, i) => {
              const on = rhythm.weekdays.includes(i);
              return (
                <span
                  key={d}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-xs font-semibold",
                    on ? "bg-[hsl(var(--cat))] text-white" : "bg-foreground/[0.05] text-muted-foreground",
                  )}
                  aria-current={on ? "true" : undefined}
                >
                  {d}
                </span>
              );
            })}
          </div>
        </div>
        {covered && (
          <div>
            <PeriodTrack blocks={[{ ...covered, label: `${rhythm.time}–${rhythm.endTime}`, hsl }]} times />
            {!rhythm.periods && <p className="mt-1 text-xs text-muted-foreground">Eigene Uhrzeit, nicht nach Schulstunden (z. B. außer Haus).</p>}
          </div>
        )}
        <p className="text-sm">
          {rhythm.next ? (
            <>
              <span className="text-muted-foreground">Nächster Termin: </span>
              <strong>{fmtNext.format(new Date(rhythm.next))}</strong>
              <span className="text-muted-foreground"> · {inDays(schoolDayDiff(today, rhythm.next))}</span>
              {rhythm.total > 1 && <span className="text-muted-foreground"> · noch {rhythm.upcoming} von {rhythm.total} Terminen</span>}
            </>
          ) : (
            <span className="text-muted-foreground">Alle {rhythm.total} Termine sind vorbei.</span>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
