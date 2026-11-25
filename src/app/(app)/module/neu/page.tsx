import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { loadModuleFormOptions } from "@/lib/services/modules";
import { createModuleAction } from "@/server/module-actions";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { ModuleForm } from "@/components/modules/module-form";

export const metadata: Metadata = { title: "Neues Modul" };

export default async function NewModulePage() {
  const user = await requirePermission("modules.createOwn");
  const isAdmin = user.role === "ADMIN";
  const options = await loadModuleFormOptions();
  const defaultYear = options.schoolYears.find((y) => y.status === "ACTIVE") ?? options.schoolYears[0];

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/module" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Module
      </Link>
      <PageHeader
        title="Neues Modul"
        description={
          isAdmin
            ? "Termine werden aus Rhythmus, Zeitraum und Dauer automatisch erzeugt und lassen sich danach einzeln anpassen."
            : "Das Modul wird als Entwurf gespeichert. Die Administration prüft und veröffentlicht es."
        }
      />
      {options.schoolYears.length === 0 ? (
        <Alert tone="warning">Es gibt noch kein offenes Schuljahr. Bitte zuerst ein Schuljahr anlegen.</Alert>
      ) : (
        <ModuleForm
          action={createModuleAction}
          mode="create"
          isAdmin={isAdmin}
          defaults={{ schoolYearId: defaultYear?.id, supervisorIds: isAdmin ? [] : [user.id], leadSupervisorId: isAdmin ? undefined : user.id }}
          {...options}
        />
      )}
    </div>
  );
}
