import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { SCHOOL_YEAR_STATUS_LABELS, SCHOOL_YEAR_STATUS_TONES } from "@/lib/school-years-ui";
import { updateSchoolYearAction } from "@/server/school-year-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SchoolYearForm } from "@/components/school-years/school-year-form";
import { SchoolYearStatusActions } from "@/components/school-years/status-actions";

export const metadata: Metadata = { title: "Schuljahr bearbeiten" };

export default async function SchoolYearPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ angelegt?: string }>;
}) {
  await requirePermission("schoolYears.manage");
  const { id } = await params;
  const { angelegt } = await searchParams;
  const db = getDb();
  const year = await db.query.schoolYears.findFirst({ where: eq(schema.schoolYears.id, id) });
  if (!year) notFound();

  const t = schema.studentHourTargets;
  const targets = await db
    .select({
      studentId: t.studentId,
      targetHours: t.targetHours,
      reason: t.reason,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      className: schema.studentProfiles.className,
    })
    .from(t)
    .innerJoin(schema.users, eq(schema.users.id, t.studentId))
    .leftJoin(schema.studentProfiles, eq(schema.studentProfiles.userId, t.studentId))
    .where(eq(t.schoolYearId, id))
    .orderBy(asc(schema.users.lastName));

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/schuljahre" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Schuljahre
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Schuljahr {year.name}</h1>
        <Badge tone={SCHOOL_YEAR_STATUS_TONES[year.status]} dot={year.status === "ACTIVE"}>
          {SCHOOL_YEAR_STATUS_LABELS[year.status]}
        </Badge>
      </div>
      {angelegt && (
        <Alert tone="success" className="mb-6">
          Schuljahr wurde angelegt. Aktiviere es, sobald es für Module und Anmeldungen verwendet werden soll.
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <SchoolYearForm action={updateSchoolYearAction.bind(null, year.id)} mode="edit" defaults={year} />
        <div className="space-y-6">
          <SchoolYearStatusActions id={year.id} status={year.status} />
          <Card>
            <CardHeader>
              <CardTitle>Individuelle Stundenziele</CardTitle>
              <CardDescription>Abweichungen vom Standard ({year.defaultTargetHours} h). Festlegen in der Benutzerverwaltung beim jeweiligen Schüler.</CardDescription>
            </CardHeader>
            <CardContent>
              {targets.length === 0 ? (
                <p className="text-sm text-muted-foreground">Keine Abweichungen.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {targets.map((s) => (
                    <li key={s.studentId}>
                      <Link href={`/admin/benutzer/${s.studentId}`} className="flex items-center justify-between gap-3 py-2 hover:text-primary">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {s.lastName}, {s.firstName}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {s.className}
                            {s.reason ? ` · ${s.reason}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 font-medium tabular">{s.targetHours} h</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
