import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Mein Profil" };

export default async function ProfilePage() {
  const session = await requireUser();
  const user = await getDb().query.users.findFirst({ where: eq(schema.users.id, session.id), with: { student: true } });
  if (!user) notFound();

  const rows: [string, string][] = [
    ["Name", `${user.firstName} ${user.lastName}`],
    ["E-Mail-Adresse", user.email],
    ["Rolle", ROLE_LABELS[user.role]],
    ...(user.student ? ([["Klasse", user.student.className]] as [string, string][]) : []),
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Mein Profil" description="Deine Kontodaten und Sicherheitseinstellungen." />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Persönliche Daten</CardTitle>
            <CardDescription>Änderungen nimmt die Administration vor.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[140px_1fr] gap-4 py-2.5">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 truncate font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <ChangePasswordForm />
      </div>
    </div>
  );
}
