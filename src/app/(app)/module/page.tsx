import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Download, Plus } from "lucide-react";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getYears, listModules, yearFromParam, type ModuleRow } from "@/lib/data";
import { canStudentChange, registrationStatus } from "@/lib/rules";
import { formatCurrency, formatDate, formatDateTime, formatHours } from "@/lib/utils";
import { RegistrationBadge } from "@/components/app/badges";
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
  const regOpen = canStudentChange(year);

  return (
    <>
      <PageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Schuljahr {year.name} · {modules.length} Module <RegistrationBadge status={registrationStatus(year)} />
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
        <Alert tone={regOpen ? "info" : "warning"} className="mb-4">
          {regOpen
            ? `Die Anmeldung ist geöffnet bis ${formatDateTime(year.registrationEnd)}. Melde dich für Module an, bis du dein Stundenziel von ${year.targetHours} Stunden erreichst.`
            : "Die Anmeldung ist derzeit geschlossen. Änderungen an deinen Anmeldungen nimmt die Administration vor."}
        </Alert>
      )}
      <Card>
        {modules.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Noch keine Module"
            description={isStudent ? "Sobald Module angeboten werden, erscheinen sie hier." : "Lege das erste Modul an."}
          />
        ) : (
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
              {modules.map((m) => {
                const enrolled = mine.has(m.id);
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
                        {regOpen && (
                          <EnrollButton moduleId={m.id} enrolled={enrolled} disabled={!enrolled && m.enrolled >= m.maxParticipants} />
                        )}
                      </TD>
                    )}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
