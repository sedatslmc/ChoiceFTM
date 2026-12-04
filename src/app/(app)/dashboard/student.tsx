import Link from "next/link";
import { Award } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { enrollmentStats, upcomingSessions } from "@/lib/data";
import { openMinutes, quota, registrationStatus, trafficLight } from "@/lib/rules";
import { formatDateTime, formatHours, progressPercent } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SessionList } from "./shared";

/** Schüler: Fortschritt, eigene Module mit Quote und Zertifikat, nächste Termine. */
export async function StudentDashboard({ user, year }: { user: SessionUser; year: SchoolYear }) {
  const [stats, upcoming] = await Promise.all([
    enrollmentStats(year.id, { studentId: user.id }),
    upcomingSessions(year.id, { studentId: user.id }, 4),
  ]);
  const completed = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const held = stats.reduce((s, r) => s + r.heldMinutes, 0);
  const planned = stats.reduce((s, r) => s + r.plannedMinutes, 0);
  const q = quota(completed, held);
  const pct = progressPercent(completed, year.targetHours * 60);
  const regOpen = registrationStatus(year) === "open";
  const missing = year.targetHours * 60 - planned;

  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Hallo {user.firstName}</h1>

      {regOpen && (
        <Alert tone="info" className="mb-6">
          Die Anmeldung ist offen bis {formatDateTime(year.registrationEnd)}.
          {missing > 0 ? ` Dir fehlen noch ${formatHours(missing)} an gebuchten Modulen.` : " Du hast genug Module gebucht."}{" "}
          <Link href="/module" className="font-medium underline">
            Module wählen
          </Link>
        </Alert>
      )}

      <Card className="mb-6">
        <CardContent className="pt-5 sm:pt-6">
          <p className="text-sm text-muted-foreground">Deine Stunden im Schuljahr {year.name}</p>
          <p className="tabular mt-1 text-3xl font-semibold">
            {formatHours(completed)} <span className="text-lg font-normal text-muted-foreground">von {year.targetHours} h</span>
          </p>
          <Progress value={pct} className="mt-4" label="Fortschritt zum Jahresziel" />
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>
              Noch offen: <strong className="text-foreground">{formatHours(openMinutes(year.targetHours, completed))}</strong>
            </span>
            <span className="flex items-center gap-2">
              Anwesenheit: <LightBadge light={trafficLight(q)} quota={q} />
            </span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>Meine Module</CardTitle>
          </CardHeader>
          {stats.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">
              Du bist noch für kein Modul angemeldet.{" "}
              <Link href="/module" className="font-medium text-primary">
                Jetzt Module wählen
              </Link>
            </CardContent>
          ) : (
            <ul className="divide-y border-t">
              {stats.map((s) => (
                <li key={s.moduleId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
                  <Link href={`/module/${s.moduleId}`} className="min-w-0 hover:text-primary">
                    <span className="block truncate text-sm font-medium">{s.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatHours(s.presentMinutes)} besucht von {formatHours(s.plannedMinutes)}
                    </span>
                  </Link>
                  <span className="flex items-center gap-2">
                    <LightBadge light={s.light} quota={s.quota} />
                    {s.successful ? (
                      <a href={`/api/zertifikat/${s.moduleId}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                        <Award /> Zertifikat
                      </a>
                    ) : (
                      s.finished && <Badge tone="danger">unter 80 %</Badge>
                    )}
                  </span>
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
