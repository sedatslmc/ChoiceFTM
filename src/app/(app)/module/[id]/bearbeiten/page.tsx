import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { canManageModule } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { getModule } from "@/lib/data";
import { deleteModuleAction } from "@/server/module-actions";
import { ActionButton } from "@/components/app/action-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleForm } from "../../module-form";
import { teacherOptions } from "../../teachers";

export const metadata: Metadata = { title: "Modul bearbeiten" };

export default async function EditModulePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("ADMIN", "TEACHER");
  const { id } = await params;
  const mod = await getModule(id);
  if (!mod) notFound();
  if (!canManageModule(user, mod)) redirect(`/module/${id}`);
  const { teacher, schoolYear, ...module } = mod;
  void teacher;
  void schoolYear;
  return (
    <>
      <PageHeader title={`Modul ${mod.number} bearbeiten`} description={mod.title} />
      <div className="max-w-4xl space-y-6">
        <Card>
          <CardContent className="pt-6 sm:pt-6">
            <ModuleForm module={module} teachers={user.role === "ADMIN" ? await teacherOptions() : undefined} />
          </CardContent>
        </Card>
        <Card className="border-danger/30">
          <CardHeader>
            <CardTitle>Modul löschen</CardTitle>
            <CardDescription>Löscht das Modul mit allen Terminen, Anmeldungen und erfassten Anwesenheiten. Das lässt sich nicht rückgängig machen.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionButton variant="secondary" action={deleteModuleAction.bind(null, mod.id)} confirm="Endgültig löschen">
              Modul löschen
            </ActionButton>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
