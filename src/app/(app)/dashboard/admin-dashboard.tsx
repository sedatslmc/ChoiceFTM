import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, GraduationCap, MailQuestion, UsersRound } from "lucide-react";
import { and, desc, eq, ne, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { formatDate, formatDateTime } from "@/lib/utils";
import { auditActionLabel } from "@/lib/audit-labels";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";


export async function AdminDashboard({ user }: { user: SessionUser }) {
  const db = getDb();
  const { users, modules, auditLogs } = schema;
  const [students, teachers, invited, moduleCount, year, activity] = await Promise.all([
    db.$count(users, and(eq(users.role, "STUDENT"), eq(users.status, "ACTIVE"))),
    db.$count(users, and(eq(users.role, "TEACHER"), eq(users.status, "ACTIVE"))),
    db.$count(users, eq(users.status, "INVITED")),
    db.$count(modules, ne(modules.status, "INACTIVE")),
    getActiveSchoolYear(),
    db.query.auditLogs.findMany({
      limit: 8,
      orderBy: desc(auditLogs.createdAt),
      where: notInArray(auditLogs.action, ["auth.login", "auth.logout"]),
      with: { actor: { columns: { firstName: true, lastName: true } } },
    }),
  ]);

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description="Schulweiter Überblick über Benutzer, Module und das laufende Schuljahr."
        actions={
          <Link href="/admin/benutzer/neu" className={buttonVariants()}>
            Benutzer anlegen
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Aktive Schüler" value={students} icon={GraduationCap} />
        <StatCard label="Lehrpersonen & Betreuer" value={teachers} icon={UsersRound} />
        <StatCard label="Offene Einladungen" value={invited} icon={MailQuestion} hint="Konten ohne gesetztes Passwort" />
        <StatCard label="Module" value={moduleCount} icon={BookOpen} hint="aktiv, alle Schuljahre" />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="size-4 text-primary" /> Schuljahr
            </CardTitle>
            <CardDescription>Aktives Schuljahr und Stundenziel</CardDescription>
          </CardHeader>
          <CardContent>
            {year ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-semibold">{year.name}</span>
                  <Badge tone="success" dot>
                    Aktiv
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Zeitraum</dt>
                    <dd className="font-medium">
                      {formatDate(year.startDate)} – {formatDate(year.endDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Stundenziel</dt>
                    <dd className="font-medium tabular">{year.defaultTargetHours} h</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Kein aktives Schuljahr.{" "}
                <Link href="/admin/schuljahre" className="font-medium text-primary hover:underline">
                  Schuljahr aktivieren
                </Link>
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Letzte Änderungen</CardTitle>
              <CardDescription>Aus dem Änderungsprotokoll</CardDescription>
            </div>
            <Link href="/admin/benutzer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Benutzer <ArrowRight />
            </Link>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch keine Änderungen protokolliert.</p>
            ) : (
              <ul className="divide-y">
                {activity.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">
                        {entry.actor ? `${entry.actor.firstName} ${entry.actor.lastName}` : "System"}
                      </span>{" "}
                      <span className="text-muted-foreground">{auditActionLabel(entry.action)}</span>
                    </span>
                    <time className="shrink-0 text-xs text-muted-foreground">{formatDateTime(entry.createdAt)}</time>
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
