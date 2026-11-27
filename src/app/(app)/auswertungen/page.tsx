import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getYears, studentTotals, yearFromParam } from "@/lib/data";
import { LIGHT_LABELS, type Light } from "@/lib/rules";
import { formatHours } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { YearSelect } from "@/components/app/year-select";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Auswertungen" };

const EXPORTS = [
  ["module", "Module", "Alle Module mit Eckdaten und Belegung"],
  ["teilnehmer", "Teilnehmer je Modul", "Alle Anmeldungen mit Stunden und Quote"],
  ["stunden", "Stunden je Schüler", "Gebucht, absolviert, offen, Quote"],
  ["nicht-zugeteilt", "Nicht zugeteilte Schüler", "Unter dem Stundenziel gebucht oder ohne Modul"],
  ["erfolgreich", "Erfolgreiche Module je Schüler", "Abgeschlossene Module mit Quote ≥ 80 %"],
  ["anwesenheit", "Anwesenheitsübersicht", "Jeder vergangene Termin je Teilnehmer"],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ jahr?: string; ampel?: string }> }) {
  await requireUser("ADMIN");
  const { jahr, ampel } = await searchParams;
  const year = await yearFromParam(jahr);
  if (!year) return <PageHeader title="Auswertungen" description="Noch kein Schuljahr angelegt." />;
  const totals = await studentTotals(year);
  const lights = (["green", "yellow", "red", "neutral"] as Light[]).map((l) => ({ l, n: totals.filter((t) => t.light === l).length }));
  const filter = lights.some((x) => x.l === ampel) ? (ampel as Light) : undefined;
  const shown = filter ? totals.filter((t) => t.light === filter) : totals;
  const insufficient = totals.filter((t) => t.insufficient);
  const q = `jahr=${year.id}`;

  return (
    <>
      <PageHeader
        title="Auswertungen"
        description={`Schuljahr ${year.name} · Stundenziel ${year.targetHours} h · ${totals.length} Schüler`}
        actions={<YearSelect years={await getYears()} current={year.id} path="/auswertungen" />}
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>CSV-Exporte</CardTitle>
          <CardDescription>Für Excel, mit Semikolon getrennt.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {EXPORTS.map(([key, label, hint]) => (
            <a key={key} href={`/api/export/${key}?${q}`} className="flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40">
              <Download className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </a>
          ))}
        </CardContent>
      </Card>

      <Card className="mb-6" id="zuteilung">
        <CardHeader>
          <CardTitle>Nicht ausreichend zugeteilt ({insufficient.length})</CardTitle>
          <CardDescription>Schüler, deren gebuchte Module zusammen weniger als {year.targetHours} Stunden ergeben.</CardDescription>
        </CardHeader>
        {insufficient.length === 0 ? (
          <CardContent className="text-sm text-muted-foreground">Alle Schüler haben genug Stunden gebucht.</CardContent>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Klasse</TH>
                <TH>Module</TH>
                <TH>Gebucht</TH>
                <TH>Fehlt</TH>
              </TR>
            </THead>
            <TBody>
              {insufficient.map((t) => (
                <TR key={t.id}>
                  <TD>
                    <Link href={`/benutzer/${t.id}`} className="font-medium hover:text-primary">
                      {t.lastName}, {t.firstName}
                    </Link>
                  </TD>
                  <TD>{t.className ?? "–"}</TD>
                  <TD>{t.modules === 0 ? <Badge tone="danger">keins</Badge> : t.modules}</TD>
                  <TD className="tabular">{formatHours(t.plannedMinutes)}</TD>
                  <TD className="tabular text-danger">{formatHours(year.targetHours * 60 - t.plannedMinutes)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stunden und Anwesenheit je Schüler</CardTitle>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link href={`/auswertungen?${q}`} className={buttonVariants({ size: "sm", variant: filter ? "ghost" : "secondary" })}>
              Alle ({totals.length})
            </Link>
            {lights.map(({ l, n }) => (
              <Link key={l} href={`/auswertungen?${q}&ampel=${l}`} className={buttonVariants({ size: "sm", variant: filter === l ? "secondary" : "ghost" })}>
                {LIGHT_LABELS[l]} ({n})
              </Link>
            ))}
          </div>
        </CardHeader>
        <Table>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH className="hidden sm:table-cell">Klasse</TH>
              <TH>Absolviert</TH>
              <TH className="hidden md:table-cell">Offen</TH>
              <TH>Quote</TH>
            </TR>
          </THead>
          <TBody>
            {shown.map((t) => (
              <TR key={t.id}>
                <TD>
                  <Link href={`/benutzer/${t.id}`} className="font-medium hover:text-primary">
                    {t.lastName}, {t.firstName}
                  </Link>
                </TD>
                <TD className="hidden sm:table-cell">{t.className ?? "–"}</TD>
                <TD className="tabular">{formatHours(t.completedMinutes)}</TD>
                <TD className="tabular hidden md:table-cell">{formatHours(t.openMinutes)}</TD>
                <TD>
                  <LightBadge light={t.light} quota={t.quota} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
