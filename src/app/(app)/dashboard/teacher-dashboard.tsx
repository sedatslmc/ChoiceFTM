import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Plus } from "lucide-react";
import { and, asc, eq, gte, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { seatCounts } from "@/lib/services/enrollments";
import { openAttendanceSessions } from "@/lib/services/attendance";
import { MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { formatDate, formatTime, formatWeekday } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export async function TeacherDashboard({ user }: { user: SessionUser }) {
  const db = getDb();
  const { moduleSupervisors: ms, modules: m, moduleSessions: s } = schema;
  const own = db.select({ id: ms.moduleId }).from(ms).where(eq(ms.userId, user.id));
  const [mods, upcoming] = await Promise.all([
    db
      .select({ id: m.id, title: m.title, status: m.status, max: m.maxParticipants })
      .from(m)
      .where(and(inArray(m.id, own), ne(m.status, "INACTIVE")))
      .orderBy(asc(m.title)),
    db
      .select({ id: s.id, startsAt: s.startsAt, title: m.title, moduleId: m.id })
      .from(s)
      .innerJoin(m, eq(m.id, s.moduleId))
      .where(and(inArray(s.moduleId, own), eq(s.cancelled, false), gte(s.startsAt, new Date())))
      .orderBy(asc(s.startsAt))
      .limit(6),
  ]);
  const [counts, openLists] = await Promise.all([seatCounts(mods.map((x) => x.id)), openAttendanceSessions(user, 100)]);
  const participants = [...counts.values()].reduce((a, c) => a + c.assigned, 0);

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description="Deine Module, Teilnehmer und Termine im Überblick."
        actions={
          <Link href="/module/neu" className={buttonVariants()}>
            <Plus /> Neues Modul
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="Meine Module" value={mods.length} icon={BookOpen} />
        <StatCard label="Teilnehmer gesamt" value={participants} icon={GraduationCap} />
        <Link href="/anwesenheit" className="col-span-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-span-1">
          <StatCard
            label="Offene Anwesenheitslisten"
            value={openLists.length}
            icon={ClipboardCheck}
            hint={openLists.length > 0 ? "Jetzt nachtragen" : "Alles erfasst"}
          />
        </Link>
      </div>
      {mods.length === 0 ? (
        <Card className="mt-6">
          <EmptyState icon={BookOpen} title="Noch keine Module" description="Lege dein erstes Modul an. Es wird als Entwurf gespeichert und von der Administration freigegeben." />
        </Card>
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>Meine Module</CardTitle>
              <Link href="/teilnehmer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Teilnehmer <ArrowRight />
              </Link>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {mods.map((mod) => (
                  <li key={mod.id}>
                    <Link href={`/module/${mod.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{mod.title}</span>
                        <span className="block text-xs text-muted-foreground tabular">
                          {counts.get(mod.id)!.assigned} / {mod.max} Teilnehmer
                        </span>
                      </span>
                      <Badge tone={MODULE_STATUS_TONES[mod.status]}>{MODULE_STATUS_LABELS[mod.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" /> Nächste Termine
              </CardTitle>
              <Link href="/termine" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Alle <ArrowRight />
              </Link>
            </CardHeader>
            <CardContent>
              {upcoming.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine anstehenden Termine.</p>
              ) : (
                <ul className="divide-y">
                  {upcoming.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="w-32 shrink-0 tabular text-muted-foreground">
                        {formatWeekday(t.startsAt)}, {formatDate(t.startsAt).slice(0, 6)} {formatTime(t.startsAt)}
                      </span>
                      <Link href={`/module/${t.moduleId}`} className="min-w-0 truncate font-medium hover:text-primary">
                        {t.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
