import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { yearFromParam } from "@/lib/data";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CalendarDays } from "lucide-react";
import { FlashToast } from "@/components/app/toast";
import { AdminDashboard } from "./admin";
import { StudentDashboard } from "./student";
import { TeacherDashboard } from "./teacher";
import { callName } from "@/lib/utils";

export const metadata: Metadata = { title: "Übersicht" };

/** Eine Übersicht pro Rolle: alles Wichtige auf einer Seite. */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ jahr?: string; ampel?: string; klasse?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const year = await yearFromParam(user.role === "ADMIN" ? params.jahr : undefined);
  if (!year)
    return (
      <Card>
        <EmptyState
          icon={CalendarDays}
          title={`Hallo ${callName(user)}`}
          description={
            user.role === "ADMIN"
              ? "Lege zuerst ein Schuljahr an. Danach kommen Personen und Module."
              : "Sobald die Administration ein Schuljahr anlegt, erscheint hier deine Übersicht."
          }
          action={
            user.role === "ADMIN" && (
              <Link href="/schuljahre/neu" className={buttonVariants()}>
                Schuljahr anlegen
              </Link>
            )
          }
        />
      </Card>
    );
  return (
    <>
      <FlashToast param="passwort" message="Neues Passwort gespeichert. Du bist angemeldet." />
      {user.role === "ADMIN" ? (
        <AdminDashboard year={year} lightFilter={params.ampel} classFilter={params.klasse} />
      ) : user.role === "TEACHER" ? (
        <TeacherDashboard user={user} year={year} />
      ) : (
        <StudentDashboard user={user} year={year} />
      )}
    </>
  );
}
