import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { createSchoolYearAction } from "@/server/school-year-actions";
import { PageHeader } from "@/components/ui/page-header";
import { SchoolYearForm } from "@/components/school-years/school-year-form";

export const metadata: Metadata = { title: "Neues Schuljahr" };

export default async function NewSchoolYearPage() {
  await requirePermission("schoolYears.manage");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/schuljahre" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Schuljahre
      </Link>
      <PageHeader title="Neues Schuljahr" description="Das Schuljahr wird als „Neu“ angelegt und kann danach aktiviert werden." />
      <SchoolYearForm action={createSchoolYearAction} mode="create" />
    </div>
  );
}
