import Link from "next/link";
import { Award } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { enrollmentStats, sessionsOfModules, studentCareer, upcomingSessions } from "@/lib/data";
import { PeriodTrack, type TrackBlock } from "@/components/app/period-track";
import { coveredPeriods, rhythmOf, WEEKDAY_LONG } from "@/lib/rhythm";
import { colorClasses, moduleIcon } from "@/lib/icons";
import { SchoolCareer } from "@/components/app/school-career";
import { openMinutes, quota, semesterOf, targetMinutes, trafficLight } from "@/lib/rules";
import { formatHours, progressPercent } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SessionList } from "./shared";
import { ModuleIconTile } from "@/components/app/icon-tile";
import { getNow } from "@/lib/clock";
import { utcToZoned } from "@/lib/time";

/** Schüler: Fortschritt, eigene Module mit Quote und Zertifikat, nächste Termine. */
export async function StudentDashboard({ user, year }: { user: SessionUser; year: SchoolYear }) {
  const [stats, upcoming, career] = await Promise.all([
    enrollmentStats(year.id, { studentId: user.id }),
    upcomingSessions(year.id, { studentId: user.id }, 4),
    studentCareer(user),
  ]);
  const completed = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const held = stats.reduce((s, r) => s + r.heldMinutes, 0);
  const planned = stats.reduce((s, r) => s + r.plannedMinutes, 0);
  const q = quota(completed, held);
  const pct = progressPercent(completed, targetMinutes(year.targetHours));
  const now = await getNow();
  const semester = semesterOf(utcToZoned(new Date(now)).day, year);
  const missing = targetMinutes(year.targetHours) - planned;

  // Wann sind meine Module? Je Wochentag eine Leiste mit den Schulstunden (statt Stundenplan)
  const running = stats.filter((s) => !s.finished);
  const sessionsByModule = await sessionsOfModules(running.map((s) => s.moduleId));
  const byWeekday = new Map<number, TrackBlock[]>();
  for (const s of running) {
    const r = rhythmOf(sessionsByModule.get(s.moduleId) ?? [], now);
    const covered = r && r.next ? (r.periods ?? coveredPeriods(r.time, r.endTime)) : null;
    if (!r || !covered) continue;
    for (const d of r.weekdays)
      byWeekday.set(d, [
        ...(byWeekday.get(d) ?? []),
        { ...covered, label: s.title, hsl: colorClasses(moduleIcon(s).color).hsl, href: `/module/${s.moduleId}` },
      ]);
  }
  const week = [...byWeekday].sort((a, b) => a[0] - b[0]);

  return (
    <>
      <p className="type-eyebrow text-muted-foreground">
        {new Intl.DateTimeFormat("de-AT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Vienna" }).format(new Date(now))}
      </p>
      <h1 className="type-display mb-6 mt-1 text-[1.75rem] sm:text-[2.125rem]">Hallo {user.firstName}</h1>

      {missing > 0 && (
        <Alert tone="info" className="mb-6">
          Du hast Module für {formatHours(planned)} gebucht. Bis zum Jahresziel von {year.targetHours} h fehlen dir noch{" "}
          <strong>{formatHours(missing)}</strong>. Du bist im {semester}. Semester.{" "}
          <Link href="/module" className="font-medium underline">
            Module wählen
          </Link>
        </Alert>
      )}

      <Card className="mb-6">
        <CardContent className="pt-5 sm:pt-6">
          <p className="text-sm text-muted-foreground">Besuchte Stunden im Schuljahr {year.name}</p>
          <p className="tabular mt-1 text-3xl font-semibold">
            {formatHours(completed)} <span className="text-lg font-normal text-muted-foreground">von {year.targetHours} h</span>
          </p>
          <Progress value={pct} className="mt-4" label="Fortschritt zum Jahresziel" />
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>
              Gebucht: <strong className="text-foreground">{formatHours(planned)}</strong>
            </span>
            <span>
              Noch zu besuchen: <strong className="text-foreground">{formatHours(openMinutes(year.targetHours, completed))}</strong>
            </span>
            <span className="flex items-center gap-2">
              Anwesenheitsquote: <LightBadge light={trafficLight(q)} quota={q} short />
            </span>
          </div>
        </CardContent>
      </Card>

      {week.length > 0 && (
        <Card className="mb-6" data-testid="meine-woche">
          <CardHeader>
            <CardTitle>Wann sind meine Module?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {week.map(([d, blocks], i) => (
              <div key={d} className="grid gap-2 sm:grid-cols-[7rem_1fr] sm:items-start">
                <p className="pt-2.5 text-sm font-semibold">{WEEKDAY_LONG[d]}</p>
                <PeriodTrack blocks={blocks} times={i === week.length - 1} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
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
                  <Link href={`/module/${s.moduleId}`} className="flex min-w-0 items-center gap-3 hover:text-primary">
                    <ModuleIconTile m={s} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{s.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {semesterOf(s.startDate, year)}. Semester · {formatHours(s.presentMinutes)} besucht von {formatHours(s.plannedMinutes)}
                      </span>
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
        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Nächste Termine</CardTitle>
            </CardHeader>
            <SessionList sessions={upcoming} />
          </Card>
        </div>
      </div>
      {/* Ab der 4. Klasse: alle bisherigen Schuljahre auf einen Blick */}
      {career.length > 1 && (
        <div className="mt-6">
          <SchoolCareer career={career} title="Meine Schuljahre" you openActive={false} />
        </div>
      )}
    </>
  );
}
