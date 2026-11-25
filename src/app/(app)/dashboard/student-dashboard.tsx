import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, Hourglass, Target } from "lucide-react";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, getStudentHourSummary } from "@/lib/services/hours";
import { LOCALE, formatDate, formatHours, formatTime, formatWeekday, minutesToHours } from "@/lib/utils";
import { listCatalog } from "@/lib/services/catalog";
import { getOpenPhase } from "@/lib/services/enrollments";
import { ENROLLMENT_STATUS_LABELS, ENROLLMENT_STATUS_TONES } from "@/lib/enrollments-ui";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";

export async function StudentDashboard({ user }: { user: SessionUser }) {
  const [year, profile] = await Promise.all([
    getActiveSchoolYear(),
    getDb().query.studentProfiles.findFirst({ where: eq(schema.studentProfiles.userId, user.id) }),
  ]);
  const [summary, catalog, phase] = year
    ? await Promise.all([getStudentHourSummary(user.id, year.id), listCatalog(year.id, user.id), getOpenPhase(year.id)])
    : [null, [], null];
  const mine = catalog.filter((m) => m.myStatus && m.myStatus !== "WITHDRAWN");
  const phaseOpen = Boolean(phase);
  const assignedIds = mine.filter((m) => m.myStatus === "ASSIGNED").map((m) => m.id);
  const ms = schema.moduleSessions;
  const upcoming = assignedIds.length
    ? await getDb()
        .select({ id: ms.id, startsAt: ms.startsAt, title: schema.modules.title })
        .from(ms)
        .innerJoin(schema.modules, eq(schema.modules.id, ms.moduleId))
        .where(and(inArray(ms.moduleId, assignedIds), eq(ms.cancelled, false), gte(ms.startsAt, new Date())))
        .orderBy(asc(ms.startsAt))
        .limit(6)
    : [];

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description={
          <>
            {profile?.className && <>Klasse {profile.className} · </>}
            {year ? `Schuljahr ${year.name}` : "Kein aktives Schuljahr"}
          </>
        }
      />

      {summary ? (
        <>
          <Card className="overflow-hidden">
            <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-muted-foreground">Fortschritt zum Jahresziel</p>
                  {summary.openMinutes === 0 && <Badge tone="success">Ziel erreicht</Badge>}
                </div>
                <p className="mt-2 text-4xl font-semibold tracking-tight tabular">
                  {minutesToHours(summary.completedMinutes).toLocaleString(LOCALE)}
                  <span className="text-xl font-normal text-muted-foreground">
                    {" "}
                    / {minutesToHours(summary.targetMinutes)} Stunden
                  </span>
                </p>
                <Progress value={summary.percent} className="mt-4 h-3" label="Fortschritt zum Jahresziel" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {summary.percent} % erreicht ·{" "}
                  {summary.openMinutes > 0
                    ? `noch ${formatHours(summary.openMinutes)} offen`
                    : `${formatHours(summary.surplusMinutes)} über dem Ziel`}
                </p>
              </div>
              <div className="flex size-28 items-center justify-center rounded-full border-[10px] border-accent text-2xl font-semibold tabular text-primary max-md:hidden">
                {summary.percent} %
              </div>
            </div>
          </Card>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Stundenziel" value={formatHours(summary.targetMinutes)} icon={Target} />
            <StatCard label="Absolviert" value={formatHours(summary.completedMinutes)} icon={CheckCircle2} hint="Durch Anwesenheit bestätigt" />
            <StatCard label="Offen" value={formatHours(summary.openMinutes)} icon={Hourglass} />
            <StatCard label="Geplant" value={formatHours(summary.plannedMinutes)} icon={CalendarClock} hint="Umfang deiner Module" />
          </div>
        </>
      ) : (
        <Card>
          <EmptyState icon={Target} title="Noch kein aktives Schuljahr" description="Sobald die Administration ein Schuljahr aktiviert, siehst du hier deinen Fortschritt." />
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Meine Module</CardTitle>
              <CardDescription>Angemeldete und zugeteilte Module</CardDescription>
            </div>
            <Link href="/schueler/module" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Entdecken <ArrowRight />
            </Link>
          </CardHeader>
          <CardContent>
            {mine.length === 0 ? (
              <p className="text-sm text-muted-foreground">{phaseOpen ? "Die Anmeldung ist offen. Such dir deine Module aus!" : "Du hast noch keine Module."}</p>
            ) : (
              <ul className="divide-y">
                {mine.map((m) => (
                  <li key={m.id}>
                    <Link href={`/schueler/module/${m.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{m.title}</span>
                        <span className="block text-xs text-muted-foreground">{formatHours(m.totalMinutes)}</span>
                      </span>
                      <Badge tone={ENROLLMENT_STATUS_TONES[m.myStatus!]}>{ENROLLMENT_STATUS_LABELS[m.myStatus!]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Kommende Termine</CardTitle>
            <CardDescription>Deine nächsten Moduleinheiten</CardDescription>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch keine Termine.</p>
            ) : (
              <ul className="divide-y">
                {upcoming.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="w-28 shrink-0 tabular text-muted-foreground">
                      {formatWeekday(s.startsAt)}, {formatDate(s.startsAt).slice(0, 6)} {formatTime(s.startsAt)}
                    </span>
                    <span className="min-w-0 truncate font-medium">{s.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
