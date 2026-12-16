import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStats, getActiveYear, headedClasses, studentCareer } from "@/lib/data";
import { SchoolCareer } from "@/components/app/school-career";
import { parseClasses } from "@/lib/classes";
import { formatHours } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { UserForm } from "../user-form";

export const metadata: Metadata = { title: "Benutzer bearbeiten" };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("ADMIN");
  const { id } = await params;
  const user = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, id) });
  if (!user) notFound();
  const year = await getActiveYear();
  const stats = user.role === "STUDENT" && year ? await enrollmentStats(year.id, { studentId: user.id }) : [];
  const headOf = user.role === "TEACHER" ? await headedClasses(user.id) : [];
  const career = user.role === "STUDENT" ? await studentCareer(user) : [];
  const editable = { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role, className: user.className, active: user.active };
  return (
    <>
      <PageHeader
        title={`${user.firstName} ${user.lastName}`}
        description={`${user.email}${headOf.length ? ` · Klassenvorstand ${headOf.join(", ")} (änderbar beim Schuljahr)` : ""}`}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardContent className="pt-6 sm:pt-6">
            <UserForm user={editable} classes={parseClasses(year?.classes)} />
          </CardContent>
        </Card>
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
                  ))}
                </TBody>
              </Table>
            )}
          </Card>
        )}
      </div>
      {career.length > 0 && (
        <div className="mt-6">
          <SchoolCareer career={career} />
        </div>
      )}
    </>
  );
}
