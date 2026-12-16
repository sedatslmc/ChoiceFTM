import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ArrowRight, Radio } from "lucide-react";
import { getDb, schema } from "@/db";
import { enrollmentStats, moduleParticipants, type LiveSession } from "@/lib/data";
import { formatHours, formatTimeRange } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AttendanceForm } from "../module/[id]/termin/[terminId]/attendance-form";
import { attendanceVisibleWhere, getNow } from "@/lib/clock";

/**
 * Live-Ansicht für einen laufenden Termin: zuerst die Anwesenheit kontrollieren,
 * darunter der Überblick über die Teilnehmer.
 */
export async function LivePanel({ session, yearId }: { session: LiveSession; yearId: string }) {
  const [participants, records, stats] = await Promise.all([
    moduleParticipants(session.moduleId),
    (await getDb())
      .select()
      .from(schema.attendances)
      .where(and(eq(schema.attendances.sessionId, session.id), await attendanceVisibleWhere())),
    enrollmentStats(yearId, { moduleId: session.moduleId }),
  ]);
  const byStudent = new Map(records.map((r) => [r.studentId, r.present]));
  const statsBy = new Map(stats.map((s) => [s.studentId, s]));
  const started = (await getNow()) >= session.startsAt;
  const present = records.filter((r) => r.present).length;

  return (
    <Card className="mb-6 overflow-hidden ring-1 ring-primary/40">
      <div className="flex flex-wrap items-center gap-3 bg-accent px-5 py-3 sm:px-6">
        <Badge tone="danger" className="animate-pulse">
          <Radio className="size-3" /> {started ? "Läuft gerade" : "Beginnt gleich"}
        </Badge>
        <span className="font-semibold">{session.title}</span>
        <span className="text-sm text-muted-foreground">
          {formatTimeRange(session.startsAt, session.durationMinutes)}
          {session.location ? ` · ${session.location}` : ""}
        </span>
        <Link href={`/module/${session.moduleId}`} className={buttonVariants({ size: "sm", variant: "ghost", className: "ml-auto" })}>
          Zum Modul <ArrowRight />
        </Link>
      </div>
      <div className="grid gap-0 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 p-5 sm:p-6">
          <h2 className="mb-3 text-base font-semibold">1. Anwesenheit kontrollieren</h2>
          {participants.length === 0 ? (
            <p className="text-sm text-muted-foreground">Für dieses Modul ist niemand angemeldet.</p>
          ) : (
            <AttendanceForm
              sessionId={session.id}
              rows={participants.map((p) => ({
                id: p.id,
                name: `${p.lastName}, ${p.firstName}`,
                className: p.className,
                present: byStudent.has(p.id) ? byStudent.get(p.id)! : null,
              }))}
            />
          )}
        </div>
        <div className="border-t bg-foreground/[0.03] lg:border-l lg:border-t-0">
          <CardHeader>
            <CardTitle>2. Überblick</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted-foreground">Angemeldet</dt>
                <dd className="tabular text-xl font-semibold">{participants.length}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Heute anwesend</dt>
                <dd className="tabular text-xl font-semibold">
                  {records.length ? `${present} / ${records.length}` : "–"}
                </dd>
              </div>
            </dl>
            {participants.length > 0 && (
              <div>
                <p className="mb-2 text-xs text-muted-foreground">Bisherige Anwesenheitsquote je Teilnehmer</p>
                <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                  {participants.map((p) => {
                    const st = statsBy.get(p.id);
                    return (
                      <li key={p.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {p.lastName}, {p.firstName}
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="tabular text-xs text-muted-foreground">{formatHours(st?.presentMinutes ?? 0)}</span>
                          <LightBadge light={st?.light ?? "neutral"} quota={st?.quota ?? null} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </CardContent>
        </div>
      </div>
    </Card>
  );
}
