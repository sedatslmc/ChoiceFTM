import type { Metadata } from "next";
import { Clock } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StudentHours } from "@/components/hours/student-hours";

export const metadata: Metadata = { title: "Meine Stunden" };

export default async function MyHoursPage() {
  const user = await requirePermission("hours.readOwn");
  const year = await getActiveSchoolYear();
  return (
    <>
      <PageHeader title="Meine Stunden" description="Deine besuchten Stunden, Teilnahmequoten und Korrekturen." />
      {year ? (
        <StudentHours studentId={user.id} year={year} />
      ) : (
        <Card>
          <EmptyState icon={Clock} title="Kein aktives Schuljahr" description="Sobald das Schuljahr startet, siehst du hier deine Stunden." />
        </Card>
      )}
    </>
  );
}
