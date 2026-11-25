import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { ClipboardCheck, Clock, Download, Search, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear, listStudentHours } from "@/lib/services/hours";
import { cn, formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";

export const metadata: Metadata = { title: "Anwesenheit & Stunden" };

type Search = { q?: string; klasse?: string; stand?: string };
const STANDS = { offen: "Ziel nicht erreicht", erreicht: "Ziel erreicht", ohne: "Ohne Module" } as const;

export default async function HoursOverviewPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("hours.adjust");
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const className = sp.klasse?.trim() || undefined;
  const stand = (Object.keys(STANDS) as (keyof typeof STANDS)[]).find((s) => s === sp.stand);
  const year = await getActiveSchoolYear();

  if (!year) {
    return (
      <>
        <PageHeader title="Anwesenheit & Stunden" />
        <Card>
          <EmptyState icon={Clock} title="Kein aktives Schuljahr" description="Lege unter Schuljahre ein aktives Schuljahr an." />
        </Card>
      </>
    );
  }

  const [all, classes] = await Promise.all([
    listStudentHours(year, { q, className }),
    getDb().selectDistinct({ className: schema.studentProfiles.className }).from(schema.studentProfiles).orderBy(asc(schema.studentProfiles.className)),
  ]);
  const rows = all.filter((r) =>
    stand === "offen" ? r.openMinutes > 0 : stand === "erreicht" ? r.openMinutes === 0 : stand === "ohne" ? r.plannedMinutes === 0 : true,
  );
  const reached = all.filter((r) => r.openMinutes === 0).length;
  const withoutModules = all.filter((r) => r.plannedMinutes === 0).length;
  const avg = all.length ? Math.round(all.reduce((a, r) => a + r.percent, 0) / all.length) : 0;

  return (
    <>
      <PageHeader
        title="Anwesenheit & Stunden"
        description={`Stundenkonten aller Schüler im Schuljahr ${year.name}.`}
        actions={
          <>
            <a
              href={`/api/export/stunden?${new URLSearchParams(Object.entries({ jahr: year.id, klasse: className, q }).filter(([, v]) => v) as [string, string][])}`}
              className={buttonVariants({ variant: "secondary" })}
            >
              <Download /> CSV
            </a>
            <Link href="/anwesenheit" className={buttonVariants({ variant: "secondary" })}>
              <ClipboardCheck /> Anwesenheit erfassen
            </Link>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Schüler" value={String(all.length)} icon={Users} />
        <StatCard label="Ziel erreicht" value={String(reached)} hint={`${all.length - reached} noch offen`} />
        <StatCard label="Ø Fortschritt" value={`${avg} %`} />
        <StatCard label="Ohne Module" value={String(withoutModules)} hint="weder angemeldet noch zugeteilt" />
      </div>

      <Card>
        <form className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Name oder E-Mail suchen …" className="pl-9" aria-label="Suche" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <Select name="klasse" defaultValue={className ?? ""} aria-label="Klasse" className="sm:w-36">
              <option value="">Alle Klassen</option>
              {classes.map((c) => (
                <option key={c.className} value={c.className}>
                  {c.className}
                </option>
              ))}
            </Select>
            <Select name="stand" defaultValue={stand ?? ""} aria-label="Stand" className="sm:w-48">
              <option value="">Alle</option>
              {Object.entries(STANDS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary" className="col-span-2 sm:col-span-1">
              Filtern
            </Button>
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState icon={Users} title="Keine Schüler gefunden" description="Passe die Filter an." />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Name</TH>
                    <TH>Klasse</TH>
                    <TH className="text-right">Absolviert</TH>
                    <TH className="text-right">Geplant</TH>
                    <TH className="text-right">Ziel</TH>
                    <TH className="w-48">Fortschritt</TH>
                  </tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id} className="relative">
                      <TD>
                        <Link href={`/admin/stunden/${r.id}`} className="font-medium after:absolute after:inset-0">
                          {r.lastName}, {r.firstName}
                        </Link>
                      </TD>
                      <TD className="text-muted-foreground">{r.className ?? "–"}</TD>
                      <TD className="tabular text-right">{formatHours(r.completedMinutes)}</TD>
                      <TD className="tabular text-right text-muted-foreground">{formatHours(r.plannedMinutes)}</TD>
                      <TD className="tabular text-right text-muted-foreground">{formatHours(r.targetMinutes)}</TD>
                      <TD>
                        <div className="flex items-center gap-2">
                          <Progress value={r.percent} barClassName={cn(r.openMinutes === 0 && "bg-success")} label={`Fortschritt ${r.firstName} ${r.lastName}`} />
                          <span className="tabular w-10 text-right text-xs text-muted-foreground">{r.percent} %</span>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/admin/stunden/${r.id}`} className="block px-4 py-3 active:bg-muted">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">
                        {r.firstName} {r.lastName}
                        {r.className && <span className="font-normal text-muted-foreground"> · {r.className}</span>}
                      </span>
                      <span className="tabular shrink-0 text-sm text-muted-foreground">
                        {formatHours(r.completedMinutes)} / {formatHours(r.targetMinutes)}
                      </span>
                    </span>
                    <Progress value={r.percent} className="mt-2" barClassName={cn(r.openMinutes === 0 && "bg-success")} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="border-t px-4 py-3 text-sm text-muted-foreground tabular">{rows.length} Schüler</p>
      </Card>
    </>
  );
}
