import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { semester2Start } from "@/lib/rules";
import { formatDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { YearForm } from "../year-form";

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
  const year = await (await getDb()).query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, id) });
  if (!year) notFound();
  const { gespeichert } = await searchParams;
  return (
    <>
      <PageHeader title={`Schuljahr ${year.name}`} description={`2. Semester ab ${formatDate(semester2Start(year))}`} />
      {gespeichert && (
        <Alert tone="success" className="mb-6">
          Schuljahr angelegt.
        </Alert>
      )}
      <Card className="max-w-3xl">
        <CardContent className="pt-6 sm:pt-6">
          <YearForm year={year} />
        </CardContent>
      </Card>
    </>
  );
}
