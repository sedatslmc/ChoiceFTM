import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Award, BarChart3, BookOpen, Clock, Download, Percent, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { MODULE_STATUSES, type ModuleStatus } from "@/db/schema";
import { requirePermission } from "@/lib/auth/session";
import { moduleReport, summarize } from "@/lib/services/reports";
import { pickSchoolYear } from "@/lib/services/years";
import { MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Light } from "@/components/attendance/light";

export const metadata: Metadata = { title: "Auswertungen" };

type Search = { jahr?: string; betreuer?: string; status?: string; kategorie?: string };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("reports.ownModules");
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const { years, year } = await pickSchoolYear(sp.jahr);
  if (!year) {
    return (
      <>
        <PageHeader title="Auswertungen" />
        <Card>
          <EmptyState icon={BarChart3} title="Noch kein Schuljahr" />
        </Card>
      </>
    );
  }
  const filter = {
    supervisorId: isAdmin ? sp.betreuer || undefined : undefined,
    status: MODULE_STATUSES.find((s) => s === sp.status) as ModuleStatus | undefined,
    categoryId: sp.kategorie || undefined,
  };
  const db = getDb();
  const [rows, supervisors, categories] = await Promise.all([
    moduleReport(year, user, filter),
    isAdmin
      ? db
          .selectDistinct({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName })
          .from(schema.moduleSupervisors)
          .innerJoin(schema.users, eq(schema.users.id, schema.moduleSupervisors.userId))
          .orderBy(asc(schema.users.lastName))
      : Promise.resolve([]),
    db.select({ id: schema.moduleCategories.id, name: schema.moduleCategories.name }).from(schema.moduleCategories).orderBy(asc(schema.moduleCategories.name)),
  ]);
  const sum = summarize(rows);
  const qs = new URLSearchParams(
    Object.entries({ jahr: year.id, betreuer: filter.supervisorId, status: filter.status, kategorie: filter.categoryId }).filter(([, v]) => v) as [string, string][],
  ).toString();

  const exports = [
    { kind: "module", label: "Modulliste", always: true },
    { kind: "anwesenheit", label: "Anwesenheitsauswertung", always: true },
    { kind: "schulweit", label: "Schulweite Auswertung", always: false },
    { kind: "stunden", label: "Stundenübersicht pro Schüler", always: false },
    { kind: "nicht-zugeteilt", label: "Nicht zugeteilte Schüler", always: false },
    { kind: "abschluesse", label: "Erfolgreich absolvierte Module", always: false },
  ].filter((x) => x.always || isAdmin);

  return (
    <>
      <PageHeader
        title="Auswertungen"
        description={isAdmin ? `Schulweite Übersicht für das Schuljahr ${year.name}.` : `Deine Module im Schuljahr ${year.name}.`}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Module" value={String(sum.modules)} icon={BookOpen} hint={`${sum.activeModules} offen oder geschlossen`} />
        <StatCard label="Teilnehmer" value={String(sum.assigned)} icon={Users} hint={`${sum.free} freie Plätze in offenen Modulen`} />
        <StatCard label="Besuchte Stunden" value={formatHours(sum.creditedMinutes)} icon={Clock} hint={`Gesamtumfang der Module: ${formatHours(sum.offeredMinutes)}`} />
        <StatCard label="Teilnahmequote" value={sum.quota === null ? "–" : `${sum.quota} %`} icon={Percent} hint={`${sum.passed} erfolgreiche Abschlüsse`} />
      </div>
      {sum.belowMinimum > 0 && (
        <p className="mt-3 text-sm text-warning">
          {sum.belowMinimum} {sum.belowMinimum === 1 ? "Modul hat" : "Module haben"} weniger Teilnehmer als das Minimum.
        </p>
      )}

      <Card className="mt-6">
        <form className="grid grid-cols-2 gap-3 border-b p-4 sm:flex sm:flex-wrap sm:items-center">
          <Select name="jahr" defaultValue={year.id} aria-label="Schuljahr" className="sm:w-32">
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          {isAdmin && (
            <Select name="betreuer" defaultValue={filter.supervisorId ?? ""} aria-label="Betreuer" className="sm:w-48">
              <option value="">Alle Betreuer</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.lastName}, {s.firstName}
                </option>
              ))}
            </Select>
          )}
          <Select name="kategorie" defaultValue={filter.categoryId ?? ""} aria-label="Kategorie" className="sm:w-44">
            <option value="">Alle Kategorien</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select name="status" defaultValue={filter.status ?? ""} aria-label="Status" className="sm:w-40">
            <option value="">Alle Status</option>
            {MODULE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {MODULE_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary" className="col-span-2 sm:col-span-1">
            Filtern
          </Button>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={BarChart3} title="Keine Module im Filter" />
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Modul</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Belegung</TH>
                    <TH className="text-right">Frei</TH>
                    <TH className="text-right">Erfasst</TH>
                    <TH>Quote</TH>
                    <TH className="text-right">Stunden</TH>
                    <TH className="text-right">Erfolgreich</TH>
                  </tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <Link href={`/module/${r.id}/anwesenheit`} className="font-medium hover:text-primary">
                          {r.title}
                        </Link>
                        <span className="block text-xs text-muted-foreground">{r.supervisors ?? "Keine Betreuung"}</span>
                      </TD>
                      <TD>
                        <Badge tone={MODULE_STATUS_TONES[r.status]}>{MODULE_STATUS_LABELS[r.status]}</Badge>
                      </TD>
                      <TD className="tabular text-right">
                        <span className={r.assigned < r.min && r.status !== "DRAFT" ? "text-warning" : undefined}>{r.assigned}</span>
                        <span className="text-muted-foreground"> / {r.max}</span>
                      </TD>
                      <TD className="tabular text-right text-muted-foreground">{r.free}</TD>
                      <TD className="tabular text-right text-muted-foreground">
                        {r.recordedSessions} / {r.pastSessions}
                      </TD>
                      <TD>
                        <Light light={r.light} quota={r.quota} />
                      </TD>
                      <TD className="tabular text-right">{formatHours(Number(r.creditedMinutes))}</TD>
                      <TD className="tabular text-right">
                        <Link href={`/module/${r.id}/abschluss`} className="hover:text-primary">
                          {r.passed}
                        </Link>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="divide-y lg:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/module/${r.id}/anwesenheit`} className="block px-4 py-3 active:bg-muted">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{r.title}</span>
                      <Light light={r.light} quota={r.quota} className="shrink-0" />
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground tabular">
                      {MODULE_STATUS_LABELS[r.status]} · {r.assigned}/{r.max} belegt · {r.recordedSessions}/{r.pastSessions} erfasst · {r.passed} erfolgreich
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="size-4 text-primary" /> CSV-Exporte
          </CardTitle>
          <CardDescription>Die Exporte berücksichtigen Schuljahr und Filter dieser Seite. Die Dateien öffnen sich direkt in Excel oder LibreOffice.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {exports.map((x) => (
            <a key={x.kind} href={`/api/export/${x.kind}?${qs}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <Download /> {x.label}
            </a>
          ))}
          {isAdmin && (
            <Link href="/admin/zertifikate" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Award /> Zu den Zertifikaten
            </Link>
          )}
        </CardContent>
      </Card>
    </>
  );
}
