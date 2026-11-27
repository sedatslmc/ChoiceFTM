import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { registrationStatus } from "@/lib/rules";
import { setRegistrationAction } from "@/server/admin-actions";
import { ActionButton } from "@/components/app/action-button";
import { RegistrationBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { YearForm } from "../year-form";
import { toLocalInput } from "../local";

export const metadata: Metadata = { title: "Schuljahr" };

export default async function YearPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ gespeichert?: string }>;
}) {
  await requireUser("ADMIN");
  const { id } = await params;
  const year = await getDb().query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, id) });
  if (!year) notFound();
  const status = registrationStatus(year);
  const { gespeichert } = await searchParams;
  return (
    <>
      <PageHeader title={`Schuljahr ${year.name}`} description={<RegistrationBadge status={status} />} />
      {gespeichert && (
        <Alert tone="success" className="mb-6">
          Schuljahr angelegt.
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardContent className="pt-6 sm:pt-6">
            <YearForm
              key={`${year.registrationStart}-${year.registrationEnd}`}
              year={year}
              localTimes={{ start: toLocalInput(year.registrationStart), end: toLocalInput(year.registrationEnd) }}
            />
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Anmeldung schnell steuern</CardTitle>
            <CardDescription>Öffnet die Anmeldung ab sofort bis zum Schuljahresende oder schließt sie sofort.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {status === "open" ? (
              <ActionButton variant="secondary" action={setRegistrationAction.bind(null, year.id, false)} confirm="Wirklich schließen?">
                Jetzt schließen
              </ActionButton>
            ) : (
              <ActionButton action={setRegistrationAction.bind(null, year.id, true)}>Jetzt öffnen</ActionButton>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
