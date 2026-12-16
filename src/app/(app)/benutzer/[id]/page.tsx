import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStats, getActiveYear, headedClasses, listModules, studentCareer } from "@/lib/data";
import { SchoolCareer } from "@/components/app/school-career";
import { parseClasses } from "@/lib/classes";
import { formatHours } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { UserForm } from "../user-form";
import { StudentModules } from "../../klasse/student-modules";

export const metadata: Metadata = { title: "Benutzer bearbeiten" };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("ADMIN");
  const { id } = await params;
  const user = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) notFound();
  const year = await getActiveYear();
  const stats = user.role === "STUDENT" && year ? await enrollmentStats(year.id, { studentId: user.id }) : [];
  const teaching = user.role !== "STUDENT" && year ? await listModules(year.id, { teacherId: user.id }) : [];
  const present = stats.reduce((sum, x) => sum + x.presentMinutes, 0);
  const planned = stats.reduce((sum, x) => sum + x.plannedMinutes, 0);
  const headOf = user.role === "TEACHER" ? await headedClasses(user.id) : [];
  const career = user.role === "STUDENT" ? await studentCareer(user) : [];
  const editable = { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role, className: user.className, active: user.active };
  return (
    <>
      <PageHeader
        title={`${user.firstName} ${user.lastName}`}
        description={[
          user.email,
          user.role === "STUDENT" && user.className ? `Klasse ${user.className}` : null,
          user.role === "STUDENT" && year ? `${formatHours(present)} absolviert, ${formatHours(planned)} gebucht von ${year.targetHours} h` : null,
          headOf.length ? `Klassenvorstand ${headOf.join(", ")} (änderbar beim Schuljahr)` : null,
          user.active ? null : "deaktiviert",
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="pt-6 sm:pt-6">
            <UserForm user={editable} classes={parseClasses(year?.classes)} />
          </CardContent>
        </Card>
        <div className="space-y-6">
          {user.role === "STUDENT" && year && (
            <StudentModules studentId={user.id} year={year} linkModules hint="Als Administration jederzeit möglich, auch außerhalb des Anmeldezeitraums und über die Höchstzahl hinaus." />
          )}
          {user.role !== "STUDENT" && year && (
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Module {year.name}</CardTitle>
              </CardHeader>
              {teaching.length === 0 ? (
                <CardContent className="text-sm text-muted-foreground">Betreut in diesem Schuljahr kein Modul.</CardContent>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Modul</TH>
                      <TH>Plätze</TH>
                      <TH className="hidden sm:table-cell">Umfang</TH>
        {user.role === "STUDENT" && year && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Module {year.name}</CardTitle>
            </CardHeader>
            {stats.length === 0 ? (
              <CardContent className="text-sm text-muted-foreground">Noch keinem Modul zugeteilt.</CardContent>
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>Modul</TH>
                    <TH>Besucht</TH>
                    <TH>Anwesenheit</TH>
                  </TR>
                </THead>
                <TBody>
                  {stats.map((s) => (
                    <TR key={s.moduleId}>
                      <TD>
                        <Link href={`/module/${s.moduleId}`} className="font-medium hover:text-primary">
                          {s.title}
                        </Link>
                      </TD>
                      <TD className="tabular">
                        {formatHours(s.presentMinutes)} / {formatHours(s.plannedMinutes)}
                      </TD>
                      <TD>
                        <LightBadge light={s.light} quota={s.quota} />
                      </TD>
                    </TR>
                  </THead>
                  <TBody>
                    {teaching.map((m) => (
                      <TR key={m.id}>
                        <TD>
                          <Link href={`/module/${m.id}`} className="font-medium hover:text-primary">
                            {m.title}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {m.teacherId === user.id ? (m.coTeacherName ? `mit ${m.coTeacherName}` : "allein") : `2. Lehrperson, zuständig: ${m.primaryTeacherName}`}
                          </span>
                        </TD>
                        <TD className="tabular">
                          {m.enrolled} / {m.maxParticipants}
                        </TD>
                        <TD className="tabular hidden sm:table-cell">{formatHours(m.plannedMinutes)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </Card>
          )}
        </div>
      </div>
      {career.length > 0 && (
        <div className="mt-6">
          <SchoolCareer career={career} />
        </div>
      )}
    </>
  );
}
