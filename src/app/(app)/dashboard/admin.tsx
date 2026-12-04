import Link from "next/link";
import { Download, Settings } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { countUsers, getYears, listModules, studentTotals } from "@/lib/data";
import { LIGHT_LABELS, registrationStatus, type Light } from "@/lib/rules";
import { formatDateTime, formatHours } from "@/lib/utils";
import { setRegistrationAction } from "@/server/admin-actions";
import { ActionButton } from "@/components/app/action-button";
import { LightBadge, RegistrationBadge } from "@/components/app/badges";
import { YearSelect } from "@/components/app/year-select";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

const EXPORTS = [
  ["module", "Module"],
  ["teilnehmer", "Teilnehmer je Modul"],
  ["stunden", "Stunden je Schüler"],
  ["nicht-zugeteilt", "Nicht zugeteilte Schüler"],
  ["erfolgreich", "Erfolgreiche Module"],
  ["anwesenheit", "Anwesenheit"],
] as const;

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border bg-surface p-4 shadow-card">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Administrator: Schuljahr und Anmeldung, Kennzahlen, Zuteilung, Exporte und Stunden aller Schüler auf einer Seite. */
export async function AdminDashboard({ user, year, lightFilter }: { user: SessionUser; year: SchoolYear; lightFilter?: string }) {
  const [counts, modules, totals, years] = await Promise.all([countUsers(), listModules(year.id), studentTotals(year), getYears()]);
  const n = (role: string) => counts.find((c) => c.role === role)?.n ?? 0;
  const enrollments = modules.reduce((s, m) => s + m.enrolled, 0);
  const completed = totals.reduce((s, t) => s + t.completedMinutes, 0);
  const insufficient = totals.filter((t) => t.insufficient);
  const reg = registrationStatus(year);
  const lights = (["green", "yellow", "red", "neutral"] as Light[]).map((l) => ({ l, n: totals.filter((t) => t.light === l).length }));
  const filter = lights.some((x) => x.l === lightFilter) ? (lightFilter as Light) : undefined;
  const shown = filter ? totals.filter((t) => t.light === filter) : totals;
  const yearParam = year.active ? "" : `jahr=${year.id}&`;

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description={`Schuljahr ${year.name} · Stundenziel ${year.targetHours} h`}
        actions={
          <>
            <YearSelect years={years} current={year.id} path="/dashboard" />
            <Link href={`/schuljahre/${year.id}`} className={buttonVariants({ variant: "secondary" })}>
              <Settings /> Schuljahr
            </Link>
          </>
        }
      />

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between sm:pt-5">
          <div>
            <RegistrationBadge status={reg} />
            <p className="mt-1.5 text-sm text-muted-foreground">
              {reg === "open"
                ? `Schüler können sich bis ${formatDateTime(year.registrationEnd)} an- und abmelden.`
                : reg === "upcoming"
                  ? `Die Anmeldung öffnet am ${formatDateTime(year.registrationStart)}.`
                  : "Schüler können sich gerade nicht selbst anmelden. Du kannst sie in jedem Modul eintragen."}
            </p>
          </div>
          {reg === "open" ? (
            <ActionButton variant="secondary" action={setRegistrationAction.bind(null, year.id, false)} confirm="Wirklich schließen?">
              Anmeldung schließen
            </ActionButton>
          ) : (
            <ActionButton action={setRegistrationAction.bind(null, year.id, true)}>Anmeldung öffnen</ActionButton>
          )}
        </CardContent>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Schüler" value={n("STUDENT")} hint={`${n("TEACHER")} Lehrpersonen`} />
        <Stat label="Module" value={modules.length} hint={`${enrollments} Anmeldungen`} />
        <Stat label="Absolviert gesamt" value={formatHours(completed)} />
        <Stat label="Zu wenig zugeteilt" value={insufficient.length} hint={`unter ${year.targetHours} h gebucht`} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card>
          <CardHeader>
            <CardTitle>Zu wenig zugeteilt</CardTitle>
            <CardDescription>Gebuchte Module ergeben weniger als {year.targetHours} Stunden.</CardDescription>
          </CardHeader>
          {insufficient.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Alle Schüler haben genug Stunden gebucht.</CardContent>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto border-t">
              {insufficient.map((t) => (
                <li key={t.id}>
                  <Link href={`/benutzer/${t.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-muted/40 sm:px-6">
                    <span>
                      {t.lastName}, {t.firstName} <span className="text-xs text-muted-foreground">{t.className}</span>
                    </span>
                    {t.modules === 0 ? (
                      <Badge tone="danger">kein Modul</Badge>
                    ) : (
                      <span className="tabular text-muted-foreground">{formatHours(t.plannedMinutes)}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Exporte (CSV)</CardTitle>
          </CardHeader>
          <ul className="border-t py-1">
            {EXPORTS.map(([key, label]) => (
              <li key={key}>
                <a href={`/api/export/${key}?jahr=${year.id}`} className="flex items-center gap-2.5 px-5 py-2 text-sm hover:bg-muted/40 sm:px-6">
                  <Download className="size-4 text-primary" /> {label}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stunden je Schüler</CardTitle>
          <div className="flex flex-wrap gap-1.5 pt-2">
            <Link href={`/dashboard?${yearParam}`} scroll={false} className={buttonVariants({ size: "sm", variant: filter ? "ghost" : "secondary" })}>
              Alle ({totals.length})
            </Link>
            {lights.map(({ l, n }) => (
              <Link
                key={l}
                href={`/dashboard?${yearParam}ampel=${l}`}
                scroll={false}
                className={buttonVariants({ size: "sm", variant: filter === l ? "secondary" : "ghost" })}
              >
                {LIGHT_LABELS[l]} ({n})
              </Link>
            ))}
          </div>
        </CardHeader>
        {shown.length === 0 ? (
          <CardContent className="text-sm text-muted-foreground">Keine Schüler in dieser Auswahl.</CardContent>
        ) : (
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
        )}
      </Card>
    </>
  );
}
