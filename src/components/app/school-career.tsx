import { History } from "lucide-react";
import type { CareerYear } from "@/lib/data";
import { classLabel, gradeOf } from "@/lib/classes";
import { formatDate, formatHours, progressPercent } from "@/lib/utils";
import { targetMinutes } from "@/lib/rules";
import { LightBadge } from "@/components/app/badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

/**
 * Schullaufbahn: jedes Schuljahr (3. bis 5. Klasse) mit Klasse, besuchten Stunden
 * und Modulen. Ein Jahr aufklappen zeigt die Module im Detail.
 */
export function SchoolCareer({
  career,
  title = "Schullaufbahn",
  you = false,
  openActive = true,
}: {
  career: CareerYear[];
  title?: string;
  /** Text an den Schüler selbst („Dein …“) */
  you?: boolean;
  /** Aktuelles Schuljahr aufgeklappt zeigen */
  openActive?: boolean;
}) {
  if (career.length === 0) return null;
  const total = career.reduce((n, c) => n + c.presentMinutes, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" aria-hidden /> {title}
        </CardTitle>
        <CardDescription>
          {career.length === 1
            ? `${you ? "Dein" : "Ein"} Schuljahr bisher.`
            : `${career.length} Schuljahre, zusammen ${formatHours(total)} besucht.`}{" "}
          Alle Jahre bleiben gespeichert.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {career.map((c) => {
          const grade = gradeOf(c.className);
          return (
            <details key={c.year.id} open={openActive && c.year.active} className="group rounded-xl border border-border/60 px-4 py-3">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
                <span className="font-medium">
                  {grade ? `${grade}. Klasse` : "Klasse"} · {c.className ? classLabel(c.className, c.cohort) : "unbekannt"}
                </span>
                <span className="text-sm text-muted-foreground">Schuljahr {c.year.name}</span>
                <span className="ml-auto text-sm tabular">
                  {formatHours(c.presentMinutes)} <span className="text-muted-foreground">von {c.year.targetHours} h</span>
                </span>
                <Progress value={progressPercent(c.presentMinutes, targetMinutes(c.year.targetHours))} className="basis-full" label={`Schuljahr ${c.year.name}`} />
              </summary>
              {c.modules.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Keine Module.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border/60 text-sm">
                  {c.modules.map((m) => (
                    <li key={m.moduleId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{m.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(m.startDate)} – {formatDate(m.endDate)} · {m.teacherName}
                        </span>
                      </span>
                      <span className="tabular text-muted-foreground">
                        {formatHours(m.presentMinutes)} / {formatHours(m.plannedMinutes)}
                      </span>
                      <LightBadge light={m.light} quota={m.quota} />
                    </li>
                  ))}
                </ul>
              )}
            </details>
          );
        })}
      </CardContent>
    </Card>
  );
}
