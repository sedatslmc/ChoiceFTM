import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { createUserAction } from "@/server/user-actions";
import { PageHeader } from "@/components/ui/page-header";
import { UserForm } from "@/components/users/user-form";

export const metadata: Metadata = { title: "Benutzer anlegen" };

export default async function NewUserPage() {
  await requirePermission("users.manage");
  const providers = await getDb()
    .select({ id: schema.providers.id, name: schema.providers.name })
    .from(schema.providers)
    .orderBy(asc(schema.providers.name));
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/benutzer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Benutzer
      </Link>
      <PageHeader title="Benutzer anlegen" description="Neues Konto für Schüler, Lehrpersonen, Betreuer oder Administratoren." />
      <UserForm action={createUserAction} providers={providers} mode="create" />
    </div>
  );
}
