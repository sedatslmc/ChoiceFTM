import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { canManageStudent } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStats, getActiveYear, headedClasses, listModules, studentCareer } from "@/lib/data";
import { SchoolCareer } from "@/components/app/school-career";
import { formatDate, formatHours } from "@/lib/utils";
import { schoolToday } from "@/lib/clock";
import { classUnenrollAction } from "@/server/class-actions";
import { ActionButton } from "@/components/app/action-button";
import { LightBadge } from "@/components/app/badges";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ClassEnrollForm, ClassPasswordForm } from "../forms";

export const metadata: Metadata = { title: "Schüler" };

/** Klassenvorstand: ein Schüler der eigenen Klasse mit Modulen, Stunden, Eintragen und Passwort. */
export default async function ClassStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("TEACHER", "ADMIN");
  const { id } = await params;
  const student = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, id) });
  const headed = user.role === "TEACHER" ? await headedClasses(user.id) : [];
  if (!student || !canManageStudent(user, student, headed)) notFound();
  const year = await getActiveYear();
  const [stats, modules] = year ? await Promise.all([enrollmentStats(year.id, { studentId: student.id }), listModules(year.id)]) : [[], []];
  const career = await studentCareer(student);
  const booked = new Set(stats.map((s) => s.moduleId));
  const present = stats.reduce((s, x) => s + x.presentMinutes, 0);
  const planned = stats.reduce((s, x) => s + x.plannedMinutes, 0);
  const today = await schoolToday();
  const options = modules
    .filter((m) => !booked.has(m.id) && m.endDate >= today)
    .map((m) => ({ id: m.id, label: `#${m.number} ${m.title} (${formatDate(m.startDate)} – ${formatDate(m.endDate)})`, full: m.enrolled >= m.maxParticipants }));

  return (
    <>
      <Link href={`/klasse?klasse=${encodeURIComponent(student.className ?? "")}`} className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-3 -ml-2" })}>
        <ArrowLeft /> Klasse {student.className}
      </Link>
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.email} · ${formatHours(present)} absolviert, ${formatHours(planned)} gebucht${year ? ` von ${year.targetHours} h` : ""}`}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Module {year?.name}</CardTitle>
          </CardHeader>
          {stats.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Noch keinem Modul zugeteilt.</CardContent>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Modul</TH>
                  <TH className="hidden sm:table-cell">Lehrperson</TH>
                  <TH>Besucht</TH>
                  <TH>Anwesenheit</TH>
                  <TH className="text-right">
                    <span className="sr-only">Aktion</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {stats.map((s) => (
                  <TR key={s.moduleId}>
                    <TD>
                      <span className="font-medium">{s.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(s.startDate)} – {formatDate(s.endDate)}
                      </span>
                    </TD>
                    <TD className="hidden sm:table-cell">{s.teacherName}</TD>
                    <TD className="tabular">
                      {formatHours(s.presentMinutes)} / {formatHours(s.plannedMinutes)}
                    </TD>
                    <TD>
                      <LightBadge light={s.light} quota={s.quota} />
                    </TD>
                    <TD className="text-right">
                      {!s.finished && (
                        <ActionButton size="sm" variant="ghost" confirm="Wirklich austragen?" action={classUnenrollAction.bind(null, student.id, s.moduleId)}>
                          Austragen
                        </ActionButton>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <div className="space-y-6">
          {year && (
            <Card>
              <CardHeader>
                <CardTitle>In ein Modul eintragen</CardTitle>
                <CardDescription>Als Klassenvorstand jederzeit möglich, auch außerhalb des Anmeldezeitraums.</CardDescription>
              </CardHeader>
              <CardContent>
                <ClassEnrollForm studentId={student.id} modules={options} />
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Passwort vergessen?</CardTitle>
            </CardHeader>
            <CardContent>
              <ClassPasswordForm studentId={student.id} />
            </CardContent>
          </Card>
        </div>
      </div>
      {career.length > 1 && (
        <div className="mt-6">
          <SchoolCareer career={career} openActive={false} />
        </div>
      )}
    </>
  );
}
