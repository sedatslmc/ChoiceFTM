import { CalendarClock, CheckCircle2, Hourglass, Target } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear, getStudentHourSummary } from "@/lib/services/hours";
import { LOCALE, formatHours, minutesToHours } from "@/lib/utils";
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
  const summary = year ? await getStudentHourSummary(user.id, year.id) : null;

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
          <CardHeader>
            <CardTitle>Meine Module</CardTitle>
            <CardDescription>Angemeldete und zugeteilte Module</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Die Modulanmeldung wird in Phase 3 freigeschaltet.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Kommende Termine</CardTitle>
            <CardDescription>Deine nächsten Moduleinheiten</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">Noch keine Termine.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
