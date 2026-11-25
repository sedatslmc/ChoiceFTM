import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Award, Download, FileDown, Search } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { listPassed } from "@/lib/services/completions";
import { pickSchoolYear } from "@/lib/services/years";
import { formatDate, formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";

export const metadata: Metadata = { title: "Zertifikate" };

type Search = { jahr?: string; klasse?: string; modul?: string; q?: string };

export default async function CertificatesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("certificates.manage");
  const sp = await searchParams;
  const { years, year } = await pickSchoolYear(sp.jahr);
  if (!year) {
    return (
      <>
        <PageHeader title="Zertifikate" />
        <Card>
          <EmptyState icon={Award} title="Noch kein Schuljahr" />
        </Card>
      </>
    );
  }
  const db = getDb();
  const filter = { schoolYearId: year.id, className: sp.klasse || undefined, moduleId: sp.modul || undefined, q: sp.q?.trim() || undefined };
  const [rows, classes, mods] = await Promise.all([
    listPassed(filter),
    db.selectDistinct({ className: schema.studentProfiles.className }).from(schema.studentProfiles).orderBy(asc(schema.studentProfiles.className)),
    db.select({ id: schema.modules.id, title: schema.modules.title }).from(schema.modules).where(eq(schema.modules.schoolYearId, year.id)).orderBy(asc(schema.modules.title)),
  ]);
  const students = new Set(rows.map((r) => r.studentId)).size;
  const qs = new URLSearchParams(Object.entries({ jahr: year.id, klasse: filter.className, modul: filter.moduleId, q: filter.q }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PageHeader
        title="Zertifikate"
        description="Erfolgreich absolvierte Module pro Schüler. Abschlüsse werden auf der Abschlussseite des jeweiligen Moduls festgehalten."
        actions={
          <a href={`/api/export/abschluesse?${qs}`} className={buttonVariants({ variant: "secondary" })}>
            <Download /> CSV exportieren
          </a>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
        <StatCard label="Zertifikate" value={String(rows.length)} icon={Award} />
        <StatCard label="Schüler mit Zertifikat" value={String(students)} />
      </div>
      <Card>
        <form className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={filter.q} placeholder="Name suchen …" className="pl-9" aria-label="Suche" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <Select name="jahr" defaultValue={year.id} aria-label="Schuljahr" className="lg:w-32">
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </Select>
            <Select name="klasse" defaultValue={filter.className ?? ""} aria-label="Klasse" className="lg:w-32">
              <option value="">Alle Klassen</option>
              {classes.map((c) => (
                <option key={c.className} value={c.className}>
                  {c.className}
                </option>
              ))}
            </Select>
            <Select name="modul" defaultValue={filter.moduleId ?? ""} aria-label="Modul" className="lg:w-52">
              <option value="">Alle Module</option>
              {mods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">
              Filtern
            </Button>
          </div>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={Award} title="Keine Zertifikate gefunden" description="Zertifikate entstehen, sobald ein Abschluss als „Erfolgreich“ festgehalten wird." />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Schüler</TH>
                    <TH>Klasse</TH>
                    <TH>Modul</TH>
                    <TH className="text-right">Umfang</TH>
                    <TH>Ausgestellt</TH>
                    <TH>Nummer</TH>
                    <TH />
                  </tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={`${r.studentId}-${r.moduleId}`}>
                      <TD className="font-medium">
                        <Link href={`/admin/stunden/${r.studentId}`} className="hover:text-primary">
                          {r.lastName}, {r.firstName}
                        </Link>
                      </TD>
                      <TD className="text-muted-foreground">{r.className ?? "–"}</TD>
                      <TD>
                        <Link href={`/module/${r.moduleId}/abschluss`} className="hover:text-primary">
                          {r.title}
                        </Link>
                      </TD>
                      <TD className="tabular text-right text-muted-foreground">{formatHours(r.totalMinutes)}</TD>
                      <TD className="text-muted-foreground">{r.issuedAt ? formatDate(r.issuedAt) : "–"}</TD>
                      <TD className="font-mono text-xs text-muted-foreground">{r.serial ?? "–"}</TD>
                      <TD className="text-right">
                        {r.certificateId && (
                          <a href={`/api/zertifikate/${r.certificateId}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                            <FileDown /> PDF
                          </a>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {rows.map((r) => (
                <li key={`${r.studentId}-${r.moduleId}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {r.firstName} {r.lastName}
                      {r.className && <span className="font-normal text-muted-foreground"> · {r.className}</span>}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{r.title}</span>
                  </span>
                  {r.certificateId && (
                    <a href={`/api/zertifikate/${r.certificateId}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                      <FileDown /> PDF
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
