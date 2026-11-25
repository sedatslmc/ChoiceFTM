import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getManageableModule } from "@/lib/services/modules";
import { moduleAttendance } from "@/lib/services/attendance";
import { ATTENDANCE_LABELS, ATTENDANCE_SHORT } from "@/lib/attendance-ui";
import { cn, formatDate, formatHours, formatTime, formatWeekday } from "@/lib/utils";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Light } from "@/components/attendance/light";

export const metadata: Metadata = { title: "Anwesenheit" };

const CELL = { PRESENT: "bg-success-soft text-success", ABSENT: "bg-danger-soft text-danger", EXCUSED: "bg-warning-soft text-warning" } as const;

export default async function ModuleAttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("attendance.recordOwn");
  const { id } = await params;
  const mod = await getManageableModule(id, user);
  if (!mod) notFound();
  const data = await moduleAttendance(id, mod.schoolYear);
  const next = [...data.sessions].reverse().find((s) => !s.recorded) ?? data.sessions.at(-1);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={`/module/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {mod.title}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Anwesenheit</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {mod.title} · Teilnahmequote <Light light={data.moduleLight} quota={data.moduleQuota} />
          </p>
        </div>
        {next && (
          <Link href={`/module/${id}/anwesenheit/${next.id}`} className={buttonVariants()}>
            <ClipboardCheck /> {next.recorded ? "Letzten Termin bearbeiten" : `Erfassen: ${formatDate(next.startsAt)}`}
          </Link>
        )}
      </div>

      {data.sessions.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardCheck} title="Noch keine Termine" description="Sobald der erste Termin begonnen hat, kann die Anwesenheit erfasst werden." />
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Übersicht</CardTitle>
            </CardHeader>
            {data.rows.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-muted-foreground">Noch keine Teilnehmer zugeordnet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-t text-sm">
                  <thead>
                    <tr className="bg-muted/40 text-xs text-muted-foreground">
                      <th className="sticky left-0 z-10 bg-muted px-4 py-2 text-left font-medium">Schüler</th>
                      <th className="px-3 py-2 text-left font-medium">Quote</th>
                      <th className="px-3 py-2 text-right font-medium">Stunden</th>
                      {data.sessions.map((s) => (
                        <th key={s.id} className="px-1 py-2 font-medium">
                          <Link href={`/module/${id}/anwesenheit/${s.id}`} className="block rounded px-1 tabular hover:text-primary" title={`${formatDate(s.startsAt)} ${formatTime(s.startsAt)}`}>
                            {formatDate(s.startsAt).slice(0, 6)}
                          </Link>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="sticky left-0 z-10 whitespace-nowrap bg-surface px-4 py-2 font-medium">
                          {r.lastName}, {r.firstName} <span className="text-xs font-normal text-muted-foreground">{r.className}</span>
                        </td>
                        <td className="px-3 py-2">
                          <Light light={r.light} quota={r.quota} />
                        </td>
                        <td className="px-3 py-2 text-right tabular">{formatHours(r.creditedMinutes)}</td>
                        {data.sessions.map((s) => {
                          const st = r.statusFor(s.id);
                          return (
                            <td key={s.id} className="px-1 py-2 text-center">
                              <span
                                className={cn("inline-flex size-7 items-center justify-center rounded text-xs font-semibold", st ? CELL[st] : "text-muted-foreground/50")}
                                title={st ? ATTENDANCE_LABELS[st] : "nicht erfasst"}
                              >
                                {st ? ATTENDANCE_SHORT[st] : "·"}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t px-4 py-3 text-xs text-muted-foreground">
              A = anwesend · F = fehlt · E = entschuldigt. Entschuldigte Termine zählen nicht in die Quote. Grenzwerte: grün ab {mod.schoolYear.attendanceGreenMin} %, gelb ab{" "}
              {mod.schoolYear.attendanceYellowMin} %, grau unter {mod.schoolYear.attendanceMinSessions} erfassten Terminen.
            </p>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Termine</CardTitle>
            </CardHeader>
            <ul className="divide-y border-t text-sm">
              {[...data.sessions].reverse().map((s) => (
                <li key={s.id}>
                  <Link href={`/module/${id}/anwesenheit/${s.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-muted/50">
                    <span className="tabular">
                      {formatWeekday(s.startsAt)}, {formatDate(s.startsAt)}
                    </span>
                    {s.recorded ? <Badge tone="success">erfasst</Badge> : <Badge tone="warning">offen</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
