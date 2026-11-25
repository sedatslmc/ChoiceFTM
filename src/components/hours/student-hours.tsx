import { CalendarClock, CheckCircle2, Hourglass, Target } from "lucide-react";
import type { schema } from "@/db";
import { getStudentHourSummary } from "@/lib/services/hours";
import { listAdjustments, studentModuleBreakdown } from "@/lib/services/attendance";
import { ATTENDANCE_LABELS } from "@/lib/attendance-ui";
import { MODULE_KIND_LABELS } from "@/lib/modules-ui";
import { cn, formatDate, formatDateTime, formatHours } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { Light } from "@/components/attendance/light";

type Year = typeof schema.schoolYears.$inferSelect;

/** Stundenkonto eines Schülers: Zusammenfassung, je Modul mit Ampel, Korrekturen. */
export async function StudentHours({ studentId, year, adjustmentForm }: { studentId: string; year: Year; adjustmentForm?: React.ReactNode }) {
  const [summary, modules, adjustments] = await Promise.all([
    getStudentHourSummary(studentId, year.id),
    studentModuleBreakdown(studentId, year),
    listAdjustments(studentId, year.id),
  ]);
  if (!summary) return null;
  const adjustmentTotal = adjustments.reduce((a, x) => a + x.minutes, 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">Absolviert im Schuljahr {year.name}</p>
            <p className="tabular">
              <span className="text-2xl font-semibold">{formatHours(summary.completedMinutes)}</span>
              <span className="text-muted-foreground"> / {formatHours(summary.targetMinutes)}</span>
            </p>
          </div>
          <Progress value={summary.percent} className="mt-3 h-3" label="Fortschritt zum Jahresziel" />
          <p className="mt-2 text-sm text-muted-foreground">
            {summary.percent} % ·{" "}
            {summary.openMinutes > 0 ? `noch ${formatHours(summary.openMinutes)} offen` : `Ziel erreicht, ${formatHours(summary.surplusMinutes)} darüber`}
          </p>
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Stundenziel" value={formatHours(summary.targetMinutes)} icon={Target} />
        <StatCard label="Absolviert" value={formatHours(summary.completedMinutes)} icon={CheckCircle2} hint="Anwesenheit und Korrekturen" />
        <StatCard label="Offen" value={formatHours(summary.openMinutes)} icon={Hourglass} />
        <StatCard label="Geplant" value={formatHours(summary.plannedMinutes)} icon={CalendarClock} hint="Umfang deiner Module" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Module</CardTitle>
          <CardDescription>
            Anrechenbar sind nur besuchte Termine.{!year.supportCountsToTarget && " Die Förderstunde zählt in diesem Schuljahr nicht zum Jahresziel."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {modules.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Noch keine Module.</p>
          ) : (
            <ul className="divide-y border-t">
              {modules.map((m) => (
                <li key={m.id} className="px-5 py-4">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-medium">{m.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {MODULE_KIND_LABELS[m.kind]} · {m.counts.present} anwesend, {m.counts.absent} gefehlt, {m.counts.excused} entschuldigt · {m.pastSessions} von {m.sessionCount}{" "}
                          Terminen vorbei
                        </span>
                      </span>
                      <span className="flex items-center gap-4">
                        <Light light={m.light} quota={m.quota} />
                        <span className="w-28 text-right text-sm tabular">
                          <span className="font-semibold">{formatHours(m.creditedMinutes)}</span>
                          <span className="text-muted-foreground"> / {formatHours(m.totalMinutes)}</span>
                        </span>
                      </span>
                    </summary>
                    {m.records.length > 0 && (
                      <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                        {m.records.map((r) => (
                          <li key={r.sessionId} className="flex justify-between gap-3 rounded bg-muted/40 px-3 py-1.5 tabular">
                            <span>{formatDate(r.startsAt)}</span>
                            <span className={cn(r.status === "PRESENT" ? "text-success" : r.status === "ABSENT" ? "text-danger" : "text-warning")}>{ATTENDANCE_LABELS[r.status]}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Korrekturen und weitere Angebote</CardTitle>
          <CardDescription>Manuelle Anrechnungen durch die Administration, mit Begründung, Person und Zeitpunkt.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {adjustments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Keine Korrekturen.</p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {adjustments.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block">{a.reason}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.createdBy ? `${a.createdBy.firstName} ${a.createdBy.lastName}` : "System"} · {formatDateTime(a.createdAt)}
                    </span>
                  </span>
                  <Badge tone={a.minutes > 0 ? "success" : "danger"} className="tabular">
                    {a.minutes > 0 ? "+" : "−"}
                    {formatHours(Math.abs(a.minutes))}
                  </Badge>
                </li>
              ))}
              <li className="flex justify-between px-4 py-2.5 font-medium tabular">
                <span>Summe</span>
                <span>
                  {adjustmentTotal >= 0 ? "+" : "−"}
                  {formatHours(Math.abs(adjustmentTotal))}
                </span>
              </li>
            </ul>
          )}
          {adjustmentForm}
        </CardContent>
      </Card>
    </div>
  );
}
