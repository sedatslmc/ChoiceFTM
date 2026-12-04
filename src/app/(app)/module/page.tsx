import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Download, Plus } from "lucide-react";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getYears, listModules, yearFromParam, type ModuleRow } from "@/lib/data";
import { REGISTRATION_LABELS, registrationStatus, semesterOf } from "@/lib/rules";
import { todayInSchool } from "@/lib/time";
import { formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { YearSelect } from "@/components/app/year-select";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EnrollButton } from "./enroll-button";

export const metadata: Metadata = { title: "Module" };

function Seats({ m }: { m: ModuleRow }) {
  const full = m.enrolled >= m.maxParticipants;
  return (
    <span className="tabular">
      {m.enrolled} / {m.maxParticipants}
      {full ? (
        <Badge tone="danger" className="ml-2">
          voll
        </Badge>
      ) : m.enrolled < m.minParticipants ? (
        <Badge tone="warning" className="ml-2" title={`Mindestens ${m.minParticipants} Teilnehmer`}>
          min. {m.minParticipants}
        </Badge>
      ) : null}
    </span>
  );
}

export default async function ModulesPage({ searchParams }: { searchParams: Promise<{ jahr?: string; geloescht?: string }> }) {
  const user = await requireUser();
  const { jahr, geloescht } = await searchParams;
  const year = await yearFromParam(jahr);
  const isStudent = user.role === "STUDENT";
  const title = user.role === "TEACHER" ? "Meine Module" : isStudent ? "Module wählen" : "Module";

  if (!year)
    return (
      <>
        <PageHeader title={title} />
        <Card>
          <EmptyState icon={BookOpen} title="Noch kein Schuljahr angelegt" />
        </Card>
      </>
    );

  const modules = await listModules(year.id, user.role === "TEACHER" ? { teacherId: user.id } : {});
  const mine = isStudent
    ? new Set(
        (await getDb().select({ id: schema.enrollments.moduleId }).from(schema.enrollments).where(eq(schema.enrollments.studentId, user.id))).map(
          (e) => e.id,
        ),
      )
    : new Set<string>();
  const today = todayInSchool();
  const visible = isStudent ? modules.filter((m) => m.endDate >= today) : modules;
  const current = semesterOf(today, year);
  const groups = ([1, 2] as const)
    .map((sem) => ({ sem, list: visible.filter((m) => semesterOf(m.startDate, year) === sem) }))
    .filter((g) => g.list.length > 0)
    .sort((a, b) => (a.sem === current ? -1 : b.sem === current ? 1 : a.sem - b.sem));

  return (
    <>
      <PageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Schuljahr {year.name} · gerade {current}. Semester
          </span>
        }
        actions={
          <>
            {user.role === "ADMIN" && <YearSelect years={await getYears()} current={year.id} path="/module" />}
            {user.role === "ADMIN" && (
              <a href={`/api/export/module?jahr=${year.id}`} className={buttonVariants({ variant: "secondary" })}>
                <Download /> CSV
              </a>
            )}
            {!isStudent && (
              <Link href="/module/neu" className={buttonVariants()}>
                <Plus /> Neues Modul
              </Link>
            )}
          </>
        }
      />
      {geloescht && (
        <Alert tone="success" className="mb-4">
          Modul gelöscht.
        </Alert>
      )}
      {isStudent && (
        <Alert tone="info" className="mb-4">
          Deine Anmeldung gilt für ein Semester. Danach wählst du neu. Ziel im Schuljahr: {year.targetHours} Stunden.
        </Alert>
      )}
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="Noch keine Module"
            description={isStudent ? "Sobald Module angeboten werden, erscheinen sie hier." : "Lege das erste Modul an."}
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groups.map(({ sem, list }) => (
            <Card key={sem}>
              <div className="flex items-center gap-2 px-5 pt-5 pb-3 sm:px-6">
                <h2 className="text-base font-semibold">{sem}. Semester</h2>
                {sem === current && <Badge tone="primary">aktuell</Badge>}
              </div>
              <Table>
                <THead>
                  <TR>
                    <TH className="w-12">Nr.</TH>
                    <TH>Modul</TH>
                    <TH className="hidden md:table-cell">Zeitraum</TH>
                    <TH className="hidden sm:table-cell">Umfang</TH>
                    <TH>Plätze</TH>
                    {isStudent && <TH />}
                  </TR>
                </THead>
                <TBody>
                  {list.map((m) => {
                    const enrolled = mine.has(m.id);
                    const status = registrationStatus(m, today);
                    return (
                      <TR key={m.id}>
                        <TD className="tabular text-muted-foreground">{m.number}</TD>
                        <TD>
                          <Link href={`/module/${m.id}`} className="font-medium hover:text-primary">
                            {m.title}
                          </Link>
                          {enrolled && (
                            <Badge tone="success" className="ml-2">
                              angemeldet
                            </Badge>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {m.partner ? `${m.partner} · ` : ""}
                            {m.teacherName}
                            {m.location ? ` · ${m.location}` : ""}
                            {m.costCents ? ` · ${formatCurrency(m.costCents)}` : ""}
                          </p>
                        </TD>
                        <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                          {formatDate(m.startDate)} – {formatDate(m.endDate)}
                        </TD>
                        <TD className="hidden whitespace-nowrap sm:table-cell">
                          {formatHours(m.plannedMinutes)} <span className="text-xs text-muted-foreground">· {m.sessionCount} Termine</span>
                        </TD>
                        <TD className="whitespace-nowrap">
                          <Seats m={m} />
                        </TD>
                        {isStudent && (
                          <TD>
                            {enrolled ? null : status === "open" ? (
                              <EnrollButton moduleId={m.id} enrolled={false} disabled={m.enrolled >= m.maxParticipants} />
                            ) : (
                              <Badge tone="outline">{REGISTRATION_LABELS[status]}</Badge>
                            )}
                          </TD>
                        )}
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
