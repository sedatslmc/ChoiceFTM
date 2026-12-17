import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getActiveYear, getCategories, getRooms } from "@/lib/data";
import { schoolToday } from "@/lib/clock";
import { nextModuleDay } from "@/lib/rhythm";
import { enrollmentSemester } from "@/lib/rules";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleForm } from "../module-form";
import { teacherOptions } from "../teachers";

export const metadata: Metadata = { title: "Neues Modul" };

export default async function NewModulePage() {
  const user = await requireUser("ADMIN", "TEACHER");
  const year = await getActiveYear();
  const today = await schoolToday();
  const planYear = year && {
    startDate: year.startDate,
    endDate: year.endDate,
    semester2Start: year.semester2Start,
    freeDays: year.freeDays,
    today,
    defaultSemester: enrollmentSemester(today, year),
  };
  return (
    <>
      <PageHeader title="Neues Modul" description={year ? `Schuljahr ${year.name}` : undefined} />
      {!year ? (
        <Alert tone="warning">
          Es gibt noch kein Schuljahr.{" "}
          {user.role === "ADMIN" ? <Link href="/schuljahre/neu" className="underline">Jetzt anlegen</Link> : "Bitte wende dich an die Administration."}
        </Alert>
      ) : (
        <Card className="max-w-4xl">
          <CardContent className="pt-6 sm:pt-6">
            <ModuleForm teachers={await teacherOptions()} rooms={await getRooms()} categories={await getCategories()} canChooseTeacher={user.role === "ADMIN"} selfId={user.id} defaultStart={nextModuleDay(today)} planYear={planYear ?? undefined} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
