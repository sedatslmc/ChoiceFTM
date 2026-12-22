import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { canManageModule } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { getModule, moduleHasAttendance, moduleNumbers, getCategories, getRooms } from "@/lib/data";
import { copyToNextSemesterAction, deleteModuleAction } from "@/server/module-actions";
import { semesterOf } from "@/lib/rules";
import { Alert } from "@/components/ui/alert";
import { ActionButton } from "@/components/app/action-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleForm } from "../../module-form";
import { teacherOptions } from "../../teachers";

export const metadata: Metadata = { title: "Modul bearbeiten" };

export default async function EditModulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kopiert?: string }> }) {
  const user = await requireUser("ADMIN", "TEACHER");
  const { id } = await params;
  const mod = await getModule(id);
  if (!mod) notFound();
  if (!canManageModule(user, mod)) redirect(`/module/${id}`);
  const { teacher, coTeachers, coTeacherIds, schoolYear, ...module } = mod;
  const nr = (await moduleNumbers(schoolYear)).get(mod.id)?.number;
  const locked = await moduleHasAttendance(mod.id);
  void teacher;
  void coTeachers;
  return (
    <>
      <PageHeader title={`Modul ${nr} bearbeiten`} description={mod.title} />
      <div className="max-w-4xl space-y-6">
        {(await searchParams).kopiert && (
          <Alert tone="success">Modul fürs 2. Semester übernommen. Prüfe die Angaben und speichere.</Alert>
        )}
        <Card>
          <CardContent className="pt-6 sm:pt-6">
            <ModuleForm module={module} coTeacherIds={coTeacherIds} teachers={await teacherOptions()} rooms={await getRooms()} categories={await getCategories()} canChooseTeacher={user.role === "ADMIN"} selfId={user.id} />
          </CardContent>
        </Card>
        {semesterOf(mod.startDate, mod.schoolYear) === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>Fürs 2. Semester übernehmen</CardTitle>
              <CardDescription>Legt eine Kopie mit allen Angaben an, die Termine um ganze Wochen ins 2. Semester verschoben. Schüler melden sich neu an.</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionButton variant="secondary" action={copyToNextSemesterAction.bind(null, mod.id)}>
                Kopie fürs 2. Semester anlegen
              </ActionButton>
            </CardContent>
          </Card>
        )}
        <Card className="border-danger/30">
          <CardHeader>
            <CardTitle>Modul löschen</CardTitle>
            <CardDescription>
              {locked
                ? "Für dieses Modul wurde schon Anwesenheit erfasst. Damit die Stunden und Zertifikate der Schüler erhalten bleiben, kann es nicht mehr gelöscht werden. Kommende Termine kannst du auf der Modulseite einzeln löschen."
                : "Löscht das Modul mit allen Terminen und Anmeldungen. Das lässt sich nicht rückgängig machen."}
            </CardDescription>
          </CardHeader>
          {!locked && (
            <CardContent>
              <ActionButton variant="secondary" action={deleteModuleAction.bind(null, mod.id)} confirm="Endgültig löschen">
                Modul löschen
              </ActionButton>
            </CardContent>
          )}
        </Card>
      </div>
    </>
  );
}
