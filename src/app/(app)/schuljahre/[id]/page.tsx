import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { cohortOf, gradeOf, parseClasses } from "@/lib/classes";
import { classHeadList, promotionPlan } from "@/lib/data";
import { promoteClassesAction } from "@/server/admin-actions";
import { ActionButton } from "@/components/app/action-button";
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
  const perGrade = [3, 4, 5].map((g) => ({ grade: g, list: classes.filter((c) => gradeOf(c) === g) }));
  const [heads, plan, countRows, teachers] = await Promise.all([
    classHeadList(),
    promotionPlan(year),
    (await getDb())
      .select({ className: schema.classHistory.className, n: count() })
      .from(schema.classHistory)
      .where(eq(schema.classHistory.schoolYearId, year.id))
      .groupBy(schema.classHistory.className),
    (await getDb())
      .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
      .from(schema.users)
      .where(and(eq(schema.users.role, "TEACHER"), eq(schema.users.active, true)))
      .orderBy(asc(schema.users.lastName), asc(schema.users.firstName)),
  ]);
  const counts = new Map(countRows.map((r) => [r.className, r.n]));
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
          <CardTitle>Klassen</CardTitle>
          <CardDescription>
            3. bis 5. Klasse mit je bis zu 5 Klassen. Jede Klasse wird mit ihrem Jahrgang gespeichert: Die 3aWF Jahrgang {cohortOf("3a", year.endDate)} ist im nächsten Schuljahr die 4aWF Jahrgang {cohortOf("3a", year.endDate)}, mit denselben Schülern und demselben Klassenvorstand. Klick auf eine Klasse, um Schüler einzuteilen (Zahl = Schüler in der Klasse).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          {perGrade.map(({ grade, list }) => (
            <p key={grade}>
              <span className="inline-block w-40 whitespace-nowrap text-muted-foreground">
                {grade}. Klassen{list.length > 0 && ` · Jg. ${cohortOf(list[0], year.endDate)}`}
              </span>
              {list.length ? (
                list.map((c, i) => (
                  <span key={c}>
                    {i > 0 && ", "}
                    <Link href={`/schuljahre/${year.id}/klasse/${encodeURIComponent(c)}`} className="font-medium text-primary hover:underline">
                      {c}
                    </Link>
                    <span className="text-xs text-muted-foreground"> ({counts.get(c) ?? 0})</span>
                  </span>
                ))
              ) : (
                <span className="text-muted-foreground">keine Klassen</span>
              )}
              <span className="ml-2 text-xs text-muted-foreground">· {list.length} von 5 Klassen</span>
            </p>
          ))}
        </CardContent>
      </Card>
      {plan.previousYear && (
        <Card className="mt-6 max-w-3xl">
          <CardHeader>
            <CardTitle>Schuljahreswechsel</CardTitle>
            <CardDescription>
              Übernimmt die Schüler aus {plan.previousYear.name}: Die 3. Klassen werden zu 4. Klassen, die 4. zu 5. Klassen (z. B. 3aWF → 4aWF, Jahrgang bleibt gleich). Klassenvorstände wandern mit ihrer Klasse mit; die neuen 3. Klassen bekommen unten einen neuen.
              Nach der 5. Klasse wird das Konto deaktiviert; Stunden, Module und Zertifikate aller Jahre bleiben gespeichert. Wiederholer stellst du danach
              über die Klasse um. Die neuen 3. Klassen teilst du oben unter „Klassen“ ein.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!year.active ? (
              <p className="text-muted-foreground">Erst möglich, wenn dieses Schuljahr oben als aktives Schuljahr gespeichert ist.</p>
            ) : (
              <>
                <ul className="space-y-1">
                  {[...plan.moving].sort(([a], [b]) => a - b).map(([g, n]) => (
                    <li key={g}>
                      {n} Schüler von der {g}. in die {g + 1}. Klasse
                    </li>
                  ))}
                  {plan.graduating > 0 && <li>{plan.graduating} Schüler nach der 5. Klasse fertig (Konto wird deaktiviert)</li>}
                  {plan.unknown > 0 && <li className="text-muted-foreground">{plan.unknown} ohne Klasse bleiben unverändert</li>}
                  {plan.done > 0 && <li className="text-muted-foreground">{plan.done} haben schon eine Klasse in {year.name}</li>}
                </ul>
                {plan.moving.size + plan.graduating === 0 && <p className="text-muted-foreground">Alle Schüler sind für {year.name} eingeteilt.</p>}
                <ActionButton
                  confirm="Klassen jetzt übernehmen?"
                  disabled={plan.moving.size + plan.graduating === 0}
                  action={promoteClassesAction.bind(null, year.id)}
                >
                  Klassen übernehmen
                </ActionButton>
              </>
            )}
          </CardContent>
        </Card>
      )}
      <Card className="mt-6 max-w-3xl">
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
