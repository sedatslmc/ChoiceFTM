import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { parseClasses } from "@/lib/classes";
import { classHeadList } from "@/lib/data";
import { semester2Start } from "@/lib/rules";
import { formatDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ClassHeadsForm } from "../class-heads-form";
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
  const classes = parseClasses(year.classes);
  const [heads, teachers] = await Promise.all([
    classHeadList(),
    (await getDb())
      .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
      .from(schema.users)
      .where(and(eq(schema.users.role, "TEACHER"), eq(schema.users.active, true)))
      .orderBy(asc(schema.users.lastName), asc(schema.users.firstName)),
  ]);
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
      <Card id="klassenvorstaende" className="mt-6 max-w-3xl scroll-mt-24">
        <CardHeader>
          <CardTitle>Klassenvorstände</CardTitle>
          <CardDescription>
            Der Klassenvorstand sieht die Stunden seiner Klasse, trägt ihre Schüler jederzeit in Module ein oder aus und kann ihnen ein neues
            Passwort geben. Weitere Klassen oben in der Klassenliste ergänzen und speichern.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Lege oben zuerst die Klassen an.</p>
          ) : (
            <ClassHeadsForm
              key={classes.join("|")}
              yearId={year.id}
              classes={classes}
              teachers={teachers.map((t) => ({ id: t.id, name: `${t.lastName}, ${t.firstName}` }))}
              current={Object.fromEntries([...heads].map(([c, h]) => [c, h.teacherId]))}
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}
