import { enrollmentStats, listModules } from "@/lib/data";
import type { SchoolYear } from "@/db/schema";
import { formatDate, formatHours } from "@/lib/utils";
import { schoolToday } from "@/lib/clock";
import { classUnenrollAction } from "@/server/class-actions";
import { ActionButton } from "@/components/app/action-button";
import { LightBadge } from "@/components/app/badges";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import Link from "next/link";
import { ClassEnrollForm } from "./forms";

/**
 * Module eines Schülers im Schuljahr mit Stunden und Quote, Austragen und Eintragen
 * (jederzeit, auch außerhalb des Anmeldezeitraums). Für Klassenvorstand und Administration.
 */
export async function StudentModules({ studentId, year, hint, linkModules }: { studentId: string; year: SchoolYear; hint: string; linkModules?: boolean }) {
  const [stats, modules, today] = await Promise.all([enrollmentStats(year.id, { studentId }), listModules(year.id), schoolToday()]);
  const booked = new Set(stats.map((s) => s.moduleId));
  const options = modules
    .filter((m) => !booked.has(m.id) && m.endDate >= today)
    .map((m) => ({ id: m.id, label: `${m.semester}. Sem. · Nr. ${m.number} ${m.title} (${formatDate(m.startDate)} – ${formatDate(m.endDate)})`, full: m.enrolled >= m.maxParticipants }));
  return (
    <>
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Module {year.name}</CardTitle>
        </CardHeader>
        {stats.length === 0 ? (
          <CardContent className="text-sm text-muted-foreground">Noch keinem Modul zugeteilt.</CardContent>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Modul</TH>
                <TH className="hidden sm:table-cell">Lehrperson</TH>
                <TH>Besucht</TH>
                <TH>Anwesenheit</TH>
                <TH className="text-right">
                  <span className="sr-only">Aktion</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {stats.map((s) => (
                <TR key={s.moduleId}>
                  <TD>
                    {linkModules ? (
                      <Link href={`/module/${s.moduleId}`} className="font-medium hover:text-primary">
                        {s.title}
                      </Link>
                    ) : (
                      <span className="font-medium">{s.title}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(s.startDate)} – {formatDate(s.endDate)}
                    </span>
                  </TD>
                  <TD className="hidden sm:table-cell">{s.teacherName}</TD>
                  <TD className="tabular">
                    {formatHours(s.presentMinutes)} / {formatHours(s.plannedMinutes)}
                  </TD>
                  <TD>
                    <LightBadge light={s.light} quota={s.quota} />
                  </TD>
                  <TD className="text-right">
                    {!s.finished && (
                      <ActionButton size="sm" variant="ghost" confirm="Wirklich austragen?" action={classUnenrollAction.bind(null, studentId, s.moduleId)}>
                        Austragen
                      </ActionButton>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>In ein Modul eintragen</CardTitle>
          <CardDescription>{hint}</CardDescription>
        </CardHeader>
        <CardContent>
          <ClassEnrollForm studentId={studentId} modules={options} />
        </CardContent>
      </Card>
    </>
  );
}
