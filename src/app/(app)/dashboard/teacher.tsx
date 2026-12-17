import Link from "next/link";
import { ClipboardCheck, Plus } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { ModuleIconTile } from "@/components/app/icon-tile";
import { listModules, liveSessions, openAttendanceChecks, upcomingSessions } from "@/lib/data";
import { AutoRefresh } from "@/components/app/auto-refresh";
import { LivePanel } from "./live";
import { callName, formatDayShort, formatTime } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SessionList } from "./shared";

/** Lehrperson: zuerst was zu tun ist (Anwesenheit), dann eigene Module und Termine. */
export async function TeacherDashboard({ user, year }: { user: SessionUser; year: SchoolYear }) {
  const [modules, upcoming, allChecks, live] = await Promise.all([
    listModules(year.id, { teacherId: user.id }),
    upcomingSessions(year.id, { teacherId: user.id }, 5),
    openAttendanceChecks(year.id, user.id),
    liveSessions(user.id),
  ]);
  const liveIds = new Set(live.map((l) => l.id));
  const checks = allChecks.filter((c) => !liveIds.has(c.id));
  return (
    <>
      <PageHeader
        title={`Hallo ${callName(user)}`}
        description={`Schuljahr ${year.name}`}
        actions={
          <Link href="/module/neu" className={buttonVariants()}>
            <Plus /> Neues Modul
          </Link>
        }
      />

      {/* Prüft jede Minute, ob ein Termin beginnt; dann erscheint die Live-Ansicht von selbst. */}
      {live.length === 0 && <AutoRefresh seconds={60} />}
      {live.map((s) => (
        <LivePanel key={s.id} session={s} yearId={year.id} />
      ))}

      {checks.length > 0 && (
        <Card className="mb-6 border-warning/40">
          <CardHeader>
            <CardTitle>Anwesenheit eintragen ({checks.length})</CardTitle>
            <CardDescription>Diese Termine sind vorbei, aber noch nicht vollständig erfasst.</CardDescription>
          </CardHeader>
          <ul className="divide-y border-t">
            {checks.slice(0, 8).map((c) => (
              <li key={c.id}>
                <Link href={`/module/${c.moduleId}/termin/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-foreground/[0.04] sm:px-6">
                  <span className="flex min-w-0 items-center gap-3">
                    <ModuleIconTile m={c} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDayShort(c.startsAt)}, {formatTime(c.startsAt)}
                      </span>
                    </span>
                  </span>
                  <span className={buttonVariants({ size: "sm", variant: "secondary" })}>
                    <ClipboardCheck /> Erfassen
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>Meine Module</CardTitle>
          </CardHeader>
          {modules.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Noch keine Module. Lege oben dein erstes Modul an.</CardContent>
          ) : (
            <ul className="divide-y border-t">
              {modules.map((m) => (
                <li key={m.id}>
                  <Link href={`/module/${m.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-foreground/[0.04] sm:px-6">
                    <span className="flex min-w-0 items-center gap-3">
                      <ModuleIconTile m={m} size="md" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{m.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {m.nextSession ? `Nächster Termin ${formatDayShort(m.nextSession)}` : "Keine weiteren Termine"}
                        </span>
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm text-muted-foreground">
                      {m.enrolled} / {m.maxParticipants}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Nächste Termine</CardTitle>
          </CardHeader>
          <SessionList sessions={upcoming} />
        </Card>
      </div>
    </>
  );
}
