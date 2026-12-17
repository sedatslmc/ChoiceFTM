import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getActiveYear, getCategories, getRooms } from "@/lib/data";
import { schoolToday } from "@/lib/clock";
import { nextModuleDay } from "@/lib/rhythm";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleForm } from "../module-form";
import { teacherOptions } from "../teachers";

export const metadata: Metadata = { title: "Neues Modul" };

export default async function NewModulePage() {
  const user = await requireUser("ADMIN", "TEACHER");
  const year = await getActiveYear();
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
            <ModuleForm teachers={await teacherOptions()} categories={await getCategories()} canChooseTeacher={user.role === "ADMIN"} selfId={user.id} defaultStart={nextModuleDay(await schoolToday())} />
            <ModuleForm teachers={await teacherOptions()} rooms={await getRooms()} categories={await getCategories()} canChooseTeacher={user.role === "ADMIN"} selfId={user.id} defaultStart={nextFriday(await schoolToday())} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
