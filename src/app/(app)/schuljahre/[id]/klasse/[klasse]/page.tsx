import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { classLabel, cohortOf, parseClasses } from "@/lib/classes";
import { classHeadList, lessonsOf } from "@/lib/data";
import { removeFromClassAction } from "@/server/admin-actions";
import { ActionButton } from "@/components/app/action-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AssignForm } from "./assign-form";
import { LessonsForm } from "./lessons-form";
import { formatLessons } from "@/lib/lessons";

export const metadata: Metadata = { title: "Klasse" };

/**
 * Administration: wer ist in dieser Klasse? Schüler hinzufügen (z. B. die neuen 3. Klassen
 * nach dem Schuljahreswechsel) oder herausnehmen. Gilt für das aktive Schuljahr.
 */
export default async function ClassMembersPage({ params }: { params: Promise<{ id: string; klasse: string }> }) {
  await requireUser("ADMIN");
  const { id, klasse: raw } = await params;
  const klasse = decodeURIComponent(raw);
  const db = await getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, id) });
  if (!year || !parseClasses(year.classes).includes(klasse)) notFound();
  const cohort = cohortOf(klasse, year.endDate);
  const [heads, members, students, lessons, teachers] = await Promise.all([
    classHeadList(),
    db
      .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName, email: schema.users.email })
      .from(schema.classHistory)
      .innerJoin(schema.users, eq(schema.users.id, schema.classHistory.studentId))
      .where(and(eq(schema.classHistory.schoolYearId, year.id), eq(schema.classHistory.className, klasse)))
      .orderBy(asc(schema.users.lastName), asc(schema.users.firstName)),
    db
      .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName, className: schema.users.className })
      .from(schema.users)
      .where(and(eq(schema.users.role, "STUDENT"), eq(schema.users.active, true)))
      .orderBy(asc(schema.users.className), asc(schema.users.lastName), asc(schema.users.firstName)),
    lessonsOf(year.id, { className: klasse }),
    db
      .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
      .from(schema.users)
      .where(and(inArray(schema.users.role, ["TEACHER", "ADMIN"]), eq(schema.users.active, true))),
  ]);
  const memberIds = new Set(members.map((m) => m.id));
  const candidates = students
    .filter((s) => !memberIds.has(s.id))
    .map((s) => ({ id: s.id, name: `${s.lastName}, ${s.firstName}`, className: s.className }))
    // Schüler ohne Klasse zuerst
    .sort((a, b) => Number(a.className !== null) - Number(b.className !== null));
  const head = heads.get(klasse);

  return (
    <>
      <Link href={`/schuljahre/${year.id}#klassenvorstaende`} className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-3 -ml-2" })}>
        <ArrowLeft /> Schuljahr {year.name}
      </Link>
      <PageHeader
        title={`Klasse ${classLabel(klasse, cohort)}`}
        description={`Schuljahr ${year.name} · ${members.length} Schüler · Klassenvorstand: ${head?.teacherName ?? "noch keiner"}`}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>In der Klasse ({members.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {members.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch niemand. Rechts Schüler auswählen und einteilen.</p>
            ) : (
              <ul className="divide-y divide-border/60 text-sm">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`/benutzer/${m.id}`} className="font-medium hover:text-primary">
                      {m.lastName}, {m.firstName}
                    </Link>
                    {year.active && (
                      <ActionButton size="sm" variant="ghost" confirm="Wirklich herausnehmen?" action={removeFromClassAction.bind(null, m.id)}>
                        Herausnehmen
                      </ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Schüler einteilen</CardTitle>
            <CardDescription>
              Die Administration legt fest, wer in der Klasse ist. Wer schon in einer anderen Klasse ist, wechselt hierher; frühere Schuljahre bleiben
              unverändert.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {year.active ? (
              <AssignForm yearId={year.id} klasse={klasse} candidates={candidates} />
            ) : (
              <p className="text-sm text-muted-foreground">Nur im aktiven Schuljahr möglich.</p>
            )}
          </CardContent>
        </Card>
        <Card className="h-fit xl:col-span-2">
          <CardHeader>
            <CardTitle>Normaler Unterricht</CardTitle>
            <CardDescription>
              Erscheint im Stundenplan der Schüler grau hinter den Wahlmodulen, Lehrpersonen sehen ihre Stunden in ihrem eigenen Stundenplan. Eine
              Zeile pro Block: Wochentag, Von-Bis, Fach und in Klammern die Lehrperson, z. B.{" "}
              <span className="font-mono">Mo 07:45-09:25 Mathematik (Berger)</span>. Freitagnachmittag für die Wahlmodule frei lassen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LessonsForm yearId={year.id} klasse={klasse} text={formatLessons(lessons, teachers)} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
