import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ChevronLeft, Clock } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StudentHours } from "@/components/hours/student-hours";
import { AdjustmentForm } from "@/components/hours/adjustment-form";

export const metadata: Metadata = { title: "Stundenkonto" };

export default async function StudentHoursPage({ params }: { params: Promise<{ studentId: string }> }) {
  await requirePermission("hours.adjust");
  const { studentId } = await params;
  const db = getDb();
  const [student, year] = await Promise.all([
    db.query.users.findFirst({ where: and(eq(schema.users.id, studentId), eq(schema.users.role, "STUDENT")), with: { student: true } }),
    getActiveSchoolYear(),
  ]);
  if (!student) notFound();

  return (
    <>
      <Link href="/admin/stunden" className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 mb-2" })}>
        <ChevronLeft /> Alle Stundenkonten
      </Link>
      <PageHeader
        title={`${student.firstName} ${student.lastName}`}
        description={
          <>
            {student.student?.className ? `Klasse ${student.student.className} · ` : ""}
            <Link href={`/admin/benutzer/${student.id}`} className="underline-offset-4 hover:underline">
              Benutzerprofil
            </Link>
          </>
        }
      />
      {year ? (
        <StudentHours studentId={student.id} year={year} adjustmentForm={<AdjustmentForm studentId={student.id} schoolYearId={year.id} />} />
      ) : (
        <Card>
          <EmptyState icon={Clock} title="Kein aktives Schuljahr" />
        </Card>
      )}
    </>
  );
}
