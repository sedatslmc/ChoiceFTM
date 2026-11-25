import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getManageableModule, hasAttendance, loadModuleFormOptions, moduleToFormDefaults } from "@/lib/services/modules";
import { updateModuleAction } from "@/server/module-actions";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleForm } from "@/components/modules/module-form";

export const metadata: Metadata = { title: "Modul bearbeiten" };

export default async function EditModulePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("modules.createOwn");
  const { id } = await params;
  const mod = await getManageableModule(id, user);
  if (!mod) notFound();
  const [options, attendance] = await Promise.all([loadModuleFormOptions(), hasAttendance(id)]);
  // Ein archiviertes Schuljahr soll im Formular weiterhin auswählbar sein.
  if (!options.schoolYears.some((y) => y.id === mod.schoolYearId)) {
    options.schoolYears.push({ id: mod.schoolYear.id, name: mod.schoolYear.name, status: mod.schoolYear.status });
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/module/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Zurück zum Modul
      </Link>
      <PageHeader title={`${mod.title} bearbeiten`} description={`Modul #${mod.number} · Schuljahr ${mod.schoolYear.name}`} />
      <ModuleForm
        action={updateModuleAction.bind(null, id)}
        mode="edit"
        isAdmin={user.role === "ADMIN"}
        defaults={moduleToFormDefaults(mod)}
        hasSessions={!attendance}
        {...options}
      />
    </div>
  );
}
