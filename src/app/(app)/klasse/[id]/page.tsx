import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { canManageStudent } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStats, getActiveYear, headedClasses, studentCareer } from "@/lib/data";
import { SchoolCareer } from "@/components/app/school-career";
import { formatHours } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ClassPasswordForm } from "../forms";
import { StudentModules } from "../student-modules";

export const metadata: Metadata = { title: "Schüler" };

/** Klassenvorstand: ein Schüler der eigenen Klasse mit Modulen, Stunden, Eintragen und Passwort. */
export default async function ClassStudentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("TEACHER", "ADMIN");
  const { id } = await params;
  const student = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, id) });
  const headed = user.role === "TEACHER" ? await headedClasses(user.id) : [];
  if (!student || !canManageStudent(user, student, headed)) notFound();
  const year = await getActiveYear();
  const stats = year ? await enrollmentStats(year.id, { studentId: student.id }) : [];
  const career = await studentCareer(student);
  const present = stats.reduce((s, x) => s + x.presentMinutes, 0);
  const planned = stats.reduce((s, x) => s + x.plannedMinutes, 0);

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
        <div className="space-y-6">
          {year && <StudentModules studentId={student.id} year={year} hint="Als Klassenvorstand jederzeit möglich, auch außerhalb des Anmeldezeitraums." />}
        </div>
        <div className="space-y-6">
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
