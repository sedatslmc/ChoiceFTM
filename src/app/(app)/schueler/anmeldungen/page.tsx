import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear, getStudentHourSummary } from "@/lib/services/hours";
import { getOpenPhase } from "@/lib/services/enrollments";
import { listCatalog } from "@/lib/services/catalog";
import { SCHEDULE_LABELS } from "@/lib/services/schedule";
import { formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EnrollButton } from "@/components/registration/enroll-button";

export const metadata: Metadata = { title: "Meine Anmeldungen" };

export default async function MyEnrollmentsPage() {
  const user = await requirePermission("enrollments.self");
  const year = await getActiveSchoolYear();
  if (!year) {
    return (
      <>
        <PageHeader title="Meine Anmeldungen" />
        <Card>
          <EmptyState icon={ClipboardList} title="Kein aktives Schuljahr" description="Sobald das Schuljahr startet, siehst du hier deine Anmeldungen." />
        </Card>
      </>
    );
  }
  const [catalog, phase, summary] = await Promise.all([listCatalog(year.id, user.id), getOpenPhase(year.id), getStudentHourSummary(user.id, year.id)]);
  const mine = catalog.filter((m) => m.myStatus && m.myStatus !== "WITHDRAWN");
  const order = { ASSIGNED: 0, REGISTERED: 1, WAITLISTED: 2, NOT_ASSIGNED: 3, WITHDRAWN: 4 } as const;
  mine.sort((a, b) => order[a.myStatus!] - order[b.myStatus!]);
  const planned = summary?.plannedMinutes ?? 0;
  const target = summary?.targetMinutes ?? year.defaultTargetHours * 60;

  return (
    <>
      <PageHeader
        title="Meine Anmeldungen"
        description={`Schuljahr ${year.name}`}
        actions={
          <Link href="/schueler/module" className={buttonVariants()}>
            Module entdecken
          </Link>
        }
      />
      <Card className="mb-6">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">Geplante Stunden aus deinen Modulen</p>
            <p className="text-sm tabular">
              <span className="text-xl font-semibold">{formatHours(planned)}</span> / {formatHours(target)} Ziel
            </p>
          </div>
          <Progress value={Math.min(100, Math.round((planned / Math.max(1, target)) * 100))} className="mt-3 h-2.5" label="Geplante Stunden" />
          <p className="mt-2 text-sm text-muted-foreground">
            {planned >= target
              ? "Deine Module decken dein Jahresziel ab. Zählen werden die Stunden, die du tatsächlich besuchst."
              : `Es fehlen noch ${formatHours(target - planned)} bis zu deinem Jahresziel.`}
          </p>
        </CardContent>
      </Card>

      {mine.length === 0 ? (
        <Card>
          <EmptyState icon={ClipboardList} title="Noch keine Anmeldungen" description={phase ? "Die Anmeldung ist offen. Such dir deine Module aus!" : "Sobald die Anmeldung öffnet, kannst du dich für Module anmelden."} />
        </Card>
      ) : (
        <div className="space-y-3">
          {mine.map((m) => (
            <Card key={m.id}>
              <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/schueler/module/${m.id}`} className="font-semibold hover:text-primary">
                    {m.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {SCHEDULE_LABELS[m.scheduleType]} · {formatHours(m.totalMinutes)} · {m.location || "Ort folgt"}
                  </p>
                </div>
                <EnrollButton
                  moduleId={m.id}
                  status={m.myStatus}
                  registrationOpen={Boolean(phase) && m.status === "OPEN"}
                  full={m.free === 0}
                  waitlistEnabled={year.waitlistEnabled}
                  canWithdraw={year.allowSelfWithdrawal && Boolean(phase)}
                  className="shrink-0"
                />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
