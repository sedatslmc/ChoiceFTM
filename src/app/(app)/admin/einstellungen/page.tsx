import type { Metadata } from "next";
import { asc, count, eq, sql } from "drizzle-orm";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { saveProviderAction } from "@/server/catalog-actions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryManager } from "@/components/settings/category-manager";
import { ProviderList } from "@/components/settings/provider-list";
import { ProviderForm } from "@/components/settings/provider-form";
import { CertificateSettingsForm } from "@/components/settings/certificate-settings-form";
import { getCertificateSettings } from "@/lib/services/settings";

export const metadata: Metadata = { title: "Einstellungen" };

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  const db = getDb();
  const { providers: p, moduleCategories: c, modules: m, staffProfiles: st } = schema;

  const [providers, categories, certificate] = await Promise.all([
    db
      .select({
        id: p.id,
        name: p.name,
        type: p.type,
        contactName: p.contactName,
        contactEmail: p.contactEmail,
        phone: p.phone,
        website: p.website,
        modules: sql<number>`(select count(*) from ${m} where ${m.providerId} = ${col(p.id)})`,
        staff: sql<number>`(select count(*) from ${st} where ${st.providerId} = ${col(p.id)})`,
      })
      .from(p)
      .orderBy(asc(p.name)),
    db
      .select({ id: c.id, name: c.name, color: c.color, modules: count(m.id) })
      .from(c)
      .leftJoin(m, eq(m.categoryId, c.id))
      .groupBy(c.id)
      .orderBy(asc(c.name)),
    getCertificateSettings(),
  ]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Einstellungen" description="Anbieter, Modulkategorien und Zertifikate. Schuljahresbezogene Einstellungen (Stundenziel, Ampel) findest du beim jeweiligen Schuljahr." />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Anbieter</CardTitle>
            <CardDescription>Die Schule selbst und externe Partner wie Vereine, Institutionen oder Unternehmen. Externe Betreuer werden einem Anbieter zugeordnet.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ProviderList providers={providers} />
            <details className="rounded-lg border border-dashed">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">+ Neuen Anbieter anlegen</summary>
              <div className="border-t px-4 py-4">
                <ProviderForm action={saveProviderAction.bind(null, null)} submitLabel="Anbieter anlegen" />
              </div>
            </details>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Modulkategorien</CardTitle>
            <CardDescription>Für Filter und die farbige Kennzeichnung von Modulen. In Klammern: Anzahl Module.</CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryManager categories={categories} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Zertifikate</CardTitle>
            <CardDescription>Angaben, die auf jedem Teilnahmezertifikat stehen. Zertifikate werden beim Öffnen frisch erzeugt, Änderungen gelten also sofort.</CardDescription>
          </CardHeader>
          <CardContent>
            <CertificateSettingsForm settings={certificate} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
