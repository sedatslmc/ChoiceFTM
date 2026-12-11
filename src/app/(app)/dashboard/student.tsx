import Link from "next/link";
import { Award } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { enrollmentStats, studentWeeklyMinutes, upcomingSessions } from "@/lib/data";
import { expectedMinutes, hourBalance, openMinutes, quota, semesterOf, trafficLight, weeklyTargetMinutes, weekStart } from "@/lib/rules";
import { formatHours, progressPercent } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SessionList } from "./shared";
import { getNow } from "@/lib/clock";
import { addDays, utcToZoned } from "@/lib/time";

/** Schüler: Fortschritt, eigene Module mit Quote und Zertifikat, nächste Termine. */
export async function StudentDashboard({ user, year }: { user: SessionUser; year: SchoolYear }) {
  const [stats, upcoming, weekly] = await Promise.all([
    enrollmentStats(year.id, { studentId: user.id }),
    upcomingSessions(year.id, { studentId: user.id }, 4),
    studentWeeklyMinutes(user.id, year.id),
  ]);
  const completed = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const held = stats.reduce((s, r) => s + r.heldMinutes, 0);
  const planned = stats.reduce((s, r) => s + r.plannedMinutes, 0);
  const q = quota(completed, held);
  const pct = progressPercent(completed, year.targetHours * 60);
  const now = await getNow();
  const semester = semesterOf(utcToZoned(new Date(now)).day, year);
  const missing = year.targetHours * 60 - planned;
  const today = utcToZoned(new Date(now)).day;
  const balance = hourBalance(completed, expectedMinutes(year, today));
  const weeks = accountWeeks(year, weekly, today);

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
              Anwesenheit: <LightBadge light={trafficLight(q)} quota={q} />
            </span>
          </div>
          <div className="mt-4 border-t pt-4">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Stundenkonto:
              <Badge tone={balance >= 0 ? "success" : "warning"}>{balanceLabel(balance)}</Badge>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Soll bis heute: {formatWholeHours(expectedMinutes(year, today))} (im Schnitt etwa {formatWholeHours(weeklyTargetMinutes(year))} pro
              Woche). Du musst nicht jede Woche gleich viel machen: Stunden über dem Schnitt, z. B. ein ganztägiger Kurs, werden
              automatisch auf die folgenden Wochen angerechnet.
            </p>
          </div>
        </CardContent>
      </Card>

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
                  <Link href={`/module/${s.moduleId}`} className="min-w-0 hover:text-primary">
                    <span className="block truncate text-sm font-medium">{s.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {semesterOf(s.startDate, year)}. Semester · {formatHours(s.presentMinutes)} besucht von {formatHours(s.plannedMinutes)}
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
          {weeks.length > 0 && (
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Stundenkonto je Woche</CardTitle>
              </CardHeader>
              <ul className="divide-y border-t text-sm">
                {weeks.map((w) => (
                  <li key={w.week} className="flex items-center justify-between gap-3 px-5 py-2.5 sm:px-6">
                    <span className="text-muted-foreground">ab {formatWeek(w.week)}</span>
                    <span className="tabular flex items-center gap-3">
                      <span>{formatHours(w.minutes)}</span>
                      <Badge tone={w.balance >= 0 ? "success" : "warning"}>{balanceLabel(w.balance)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

const formatWholeHours = (minutes: number) => `${Math.round(minutes / 60)} h`;

/** „+3 h Guthaben“, „−4 h Rückstand“ oder „ausgeglichen“ (auf ganze Stunden gerundet). */
function balanceLabel(minutes: number): string {
  const h = Math.round(minutes / 60);
  if (h === 0) return "ausgeglichen";
  return h > 0 ? `+${h} h Guthaben` : `−${-h} h Rückstand`;
}

function formatWeek(monday: string): string {
  return new Intl.DateTimeFormat("de-AT", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(monday));
}

/**
 * Die letzten sechs Wochen bis heute: besuchte Stunden der Woche und der
 * Kontostand am Ende der Woche (bzw. heute), damit man sieht, wie Mehrstunden nachwirken.
 */
function accountWeeks(year: SchoolYear, weekly: { week: string; minutes: number }[], today: string) {
  const byWeek = new Map(weekly.map((w) => [w.week, w.minutes]));
  const first = weekStart(year.startDate);
  const current = weekStart(today < year.endDate ? today : year.endDate);
  if (today < year.startDate) return [];
  const result: { week: string; minutes: number; balance: number }[] = [];
  let done = 0;
  for (let w = first; w <= current; w = addDays(w, 7)) {
    const minutes = byWeek.get(w) ?? 0;
    done += minutes;
    const end = addDays(w, 6) < today ? addDays(w, 6) : today;
    result.push({ week: w, minutes, balance: hourBalance(done, expectedMinutes(year, end)) });
  }
  return result.slice(-6).reverse();
}
