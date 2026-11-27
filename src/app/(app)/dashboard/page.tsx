import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, CalendarClock, CircleAlert, ClipboardCheck, Clock, GraduationCap, ListChecks, Target, Users } from "lucide-react";
import { requireUser, type SessionUser } from "@/lib/auth/session";
import {
  countUsers, enrollmentStats, getActiveYear, listModules, openAttendanceChecks, studentTotals, upcomingSessions,
} from "@/lib/data";
import { openMinutes, quota, registrationStatus, trafficLight } from "@/lib/rules";
import type { SchoolYear } from "@/db/schema";
import { formatDateTime, formatDayShort, formatHours, formatTime, progressPercent } from "@/lib/utils";
import { LightBadge, RegistrationBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  const year = await getActiveYear();
  if (!year)
    return (
      <>
        <PageHeader title={`Hallo ${user.firstName}`} />
        <Alert tone="info">
          Es gibt noch kein Schuljahr.{" "}
          {user.role === "ADMIN" ? (
            <Link href="/schuljahre/neu" className="font-medium underline">
              Jetzt anlegen
            </Link>
          ) : (
            "Sobald die Administration eines anlegt, erscheint hier deine Übersicht."
          )}
        </Alert>
      </>
    );
  if (user.role === "ADMIN") return <AdminDashboard user={user} year={year} />;
  if (user.role === "TEACHER") return <TeacherDashboard user={user} year={year} />;
  return <StudentDashboard user={user} year={year} />;
}

type Props = { user: SessionUser; year: SchoolYear };

function SessionList({ sessions }: { sessions: { id: string; moduleId: string; title: string; location: string; startsAt: number; durationMinutes: number }[] }) {
  if (!sessions.length) return <CardContent className="text-sm text-muted-foreground">Keine anstehenden Termine.</CardContent>;
  return (
    <ul className="divide-y border-t">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link href={`/module/${s.moduleId}`} className="flex items-center gap-4 px-5 py-3 hover:bg-muted/40 sm:px-6">
            <span className="w-28 shrink-0 text-sm">
              <span className="block font-medium">{formatDayShort(s.startsAt)}</span>
              <span className="text-xs text-muted-foreground">
                {formatTime(s.startsAt)} · {s.durationMinutes} min
              </span>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{s.title}</span>
              {s.location && <span className="block truncate text-xs text-muted-foreground">{s.location}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function StudentDashboard({ user, year }: Props) {
  const [stats, upcoming] = await Promise.all([
    enrollmentStats(year.id, { studentId: user.id }),
    upcomingSessions(year.id, { studentId: user.id }),
  ]);
  const completed = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const held = stats.reduce((s, r) => s + r.heldMinutes, 0);
  const planned = stats.reduce((s, r) => s + r.plannedMinutes, 0);
  const open = openMinutes(year.targetHours, completed);
  const q = quota(completed, held);
  const successful = stats.filter((s) => s.successful);
  const pct = progressPercent(completed, year.targetHours * 60);
  const reg = registrationStatus(year);

  return (
    <>
      <PageHeader title={`Hallo ${user.firstName}`} description={`Dein Überblick für das Schuljahr ${year.name}`} />
      {reg === "open" && (
        <Alert tone="info" className="mb-6">
          Die Anmeldung ist geöffnet bis {formatDateTime(year.registrationEnd)}.{" "}
          <Link href="/module" className="font-medium underline">
            Zum Modulangebot
          </Link>
          {planned < year.targetHours * 60 && ` · Deine gebuchten Module ergeben erst ${formatHours(planned)} von ${year.targetHours} h.`}
        </Alert>
      )}
      <Card className="mb-6">
        <CardContent className="pt-5 sm:pt-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm text-muted-foreground">Fortschritt zum Jahresziel</p>
              <p className="tabular mt-1 text-3xl font-semibold">
                {formatHours(completed)} <span className="text-lg font-normal text-muted-foreground">/ {year.targetHours} h</span>
              </p>
            </div>
            <p className="text-sm text-muted-foreground">{pct} % erreicht</p>
          </div>
          <Progress value={pct} className="mt-4" label="Fortschritt zum Jahresziel" />
        </CardContent>
      </Card>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Absolvierte Stunden" value={formatHours(completed)} icon={Clock} />
        <StatCard label="Offene Stunden" value={formatHours(open)} icon={Target} />
        <StatCard label="Anwesenheitsquote" value={q === null ? "–" : `${q} %`} hint={<LightBadge light={trafficLight(q)} quota={q} />} icon={ClipboardCheck} />
        <StatCard label="Zertifikate" value={successful.length} hint="erfolgreich abgeschlossene Module" icon={Award} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Meine Module</CardTitle>
          </CardHeader>
          {stats.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Du bist noch für kein Modul angemeldet.</CardContent>
          ) : (
            <ul className="divide-y border-t">
              {stats.map((s) => (
                <li key={s.moduleId}>
                  <Link href={`/module/${s.moduleId}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40 sm:px-6">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{s.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatHours(s.presentMinutes)} besucht von {formatHours(s.plannedMinutes)}
                      </span>
                    </span>
                    <LightBadge light={s.light} quota={s.quota} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Nächste Termine</CardTitle>
          </CardHeader>
          <SessionList sessions={upcoming} />
        </Card>
      </div>
      {successful.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Zertifikate</CardTitle>
            <CardDescription>Für Module mit mindestens 80 % Anwesenheit.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {successful.map((s) => (
              <a key={s.moduleId} href={`/api/zertifikat/${s.moduleId}`} className={buttonVariants({ variant: "secondary" })}>
                <Award /> {s.title}
              </a>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}

async function TeacherDashboard({ user, year }: Props) {
  const [modules, upcoming, checks] = await Promise.all([
    listModules(year.id, { teacherId: user.id }),
    upcomingSessions(year.id, { teacherId: user.id }),
    openAttendanceChecks(year.id, user.id),
  ]);
  const participants = modules.reduce((s, m) => s + m.enrolled, 0);
  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description={`Schuljahr ${year.name}`}
        actions={
          <Link href="/module/neu" className={buttonVariants()}>
            Neues Modul
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label="Eigene Module" value={modules.length} icon={BookOpen} />
        <StatCard label="Teilnehmer gesamt" value={participants} icon={Users} />
        <StatCard label="Offene Anwesenheitskontrollen" value={checks.length} icon={ClipboardCheck} className="col-span-2 lg:col-span-1" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Offene Anwesenheitskontrollen</CardTitle>
            <CardDescription>Vergangene Termine, bei denen noch nicht alle Teilnehmer erfasst sind.</CardDescription>
          </CardHeader>
          {checks.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Alles erfasst.</CardContent>
          ) : (
            <ul className="divide-y border-t">
              {checks.slice(0, 10).map((c) => (
                <li key={c.id}>
                  <Link href={`/module/${c.moduleId}/termin/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40 sm:px-6">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.title}</span>
                      <span className="text-xs text-muted-foreground">{formatDayShort(c.startsAt)}</span>
                    </span>
                    <span className="text-xs text-warning">
                      {c.recorded} / {c.enrolled} erfasst
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Nächste Termine</CardTitle>
          </CardHeader>
          <SessionList sessions={upcoming} />
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Eigene Module</CardTitle>
          </CardHeader>
          {modules.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Noch keine Module.</CardContent>
          ) : (
            <ul className="divide-y border-t">
              {modules.map((m) => (
                <li key={m.id}>
                  <Link href={`/module/${m.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-muted/40 sm:px-6">
                    <span className="truncate text-sm font-medium">{m.title}</span>
                    <span className="tabular text-sm text-muted-foreground">
                      {m.enrolled} / {m.maxParticipants} Teilnehmer
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

async function AdminDashboard({ user, year }: Props) {
  const [counts, modules, totals, checks] = await Promise.all([
    countUsers(),
    listModules(year.id),
    studentTotals(year),
    openAttendanceChecks(year.id),
  ]);
  const n = (role: string) => counts.find((c) => c.role === role)?.n ?? 0;
  const enrollments = modules.reduce((s, m) => s + m.enrolled, 0);
  const completed = totals.reduce((s, t) => s + t.completedMinutes, 0);
  const planned = totals.reduce((s, t) => s + t.plannedMinutes, 0);
  const insufficient = totals.filter((t) => t.insufficient);
  const reg = registrationStatus(year);
  const avg = totals.length ? Math.round(completed / totals.length) : 0;

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Schuljahr {year.name} · Ziel {year.targetHours} h <RegistrationBadge status={reg} />
          </span>
        }
        actions={
          <Link href={`/schuljahre/${year.id}`} className={buttonVariants({ variant: "secondary" })}>
            Anmeldezeitraum verwalten
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Schüler" value={n("STUDENT")} hint={`${n("TEACHER")} Lehrpersonen`} icon={GraduationCap} />
        <StatCard label="Module" value={modules.length} icon={BookOpen} />
        <StatCard label="Anmeldungen" value={enrollments} icon={ListChecks} />
        <StatCard label="Zu wenig zugeteilt" value={insufficient.length} hint={`unter ${year.targetHours} h gebucht`} icon={CircleAlert} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Stundenübersicht</CardTitle>
            <CardDescription>Summe über alle aktiven Schüler</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Gebucht (geplant)</dt>
                <dd className="tabular text-xl font-semibold">{formatHours(planned)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Absolviert</dt>
                <dd className="tabular text-xl font-semibold">{formatHours(completed)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Ø absolviert pro Schüler</dt>
                <dd className="tabular text-xl font-semibold">{formatHours(avg)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Offene Anwesenheitskontrollen</dt>
                <dd className="tabular text-xl font-semibold">{checks.length}</dd>
              </div>
            </dl>
            <Link href="/auswertungen" className={buttonVariants({ variant: "link", className: "mt-4" })}>
              Alle Auswertungen und Exporte
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Nicht ausreichend zugeteilt</CardTitle>
            <CardDescription>Gebuchte Modulstunden unter dem Ziel von {year.targetHours} h</CardDescription>
          </CardHeader>
          {insufficient.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Alle Schüler haben genug Stunden gebucht.</CardContent>
          ) : (
            <ul className="divide-y border-t">
              {insufficient.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <Link href={`/benutzer/${t.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-muted/40 sm:px-6">
                    <span>
                      {t.lastName}, {t.firstName} <span className="text-xs text-muted-foreground">{t.className}</span>
                    </span>
                    <span className="tabular text-muted-foreground">{formatHours(t.plannedMinutes)}</span>
                  </Link>
                </li>
              ))}
              {insufficient.length > 8 && (
                <li className="px-5 py-2.5 text-sm sm:px-6">
                  <Link href="/auswertungen#zuteilung" className="font-medium text-primary">
                    Alle {insufficient.length} anzeigen
                  </Link>
                </li>
              )}
            </ul>
          )}
        </Card>
      </div>
      <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <CalendarClock className="size-3.5" />
        {reg === "open"
          ? `Anmeldung offen bis ${formatDateTime(year.registrationEnd)}`
          : reg === "upcoming"
            ? `Anmeldung öffnet am ${formatDateTime(year.registrationStart)}`
            : reg === "closed"
              ? `Anmeldung geschlossen seit ${formatDateTime(year.registrationEnd)}`
              : "Anmeldezeitraum noch nicht festgelegt"}
      </p>
    </>
  );
}
