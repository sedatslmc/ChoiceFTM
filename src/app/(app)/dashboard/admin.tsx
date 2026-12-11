import Link from "next/link";
import { Download, Settings } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { countUsers, getYears, listModules, studentTotals } from "@/lib/data";
import { LIGHT_LABELS, semester2Start, semesterOf, type Light } from "@/lib/rules";
import { formatDate, formatHours } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { YearSelect } from "@/components/app/year-select";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { mailEnabled } from "@/lib/mail";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { schoolToday } from "@/lib/clock";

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
    <div className="glass rounded-2xl p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Administrator: Schuljahr und Anmeldung, Kennzahlen, Zuteilung, Exporte und Stunden aller Schüler auf einer Seite. */
/** Schüler nach Klasse gruppieren (Klassen natürlich sortiert, z. B. 2a vor 10a). */
function byClass<T extends { className: string | null }>(list: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const t of list) {
    const key = t.className ?? "Ohne Klasse";
    map.set(key, [...(map.get(key) ?? []), t]);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b, "de", { numeric: true }));
}

export async function AdminDashboard({
  user,
  year,
  lightFilter,
  classFilter,
}: {
  user: SessionUser;
  year: SchoolYear;
  lightFilter?: string;
  classFilter?: string;
}) {
  const [counts, modules, totals, years] = await Promise.all([countUsers(), listModules(year.id), studentTotals(year), getYears()]);
  const n = (role: string) => counts.find((c) => c.role === role)?.n ?? 0;
  const enrollments = modules.reduce((s, m) => s + m.enrolled, 0);
  const completed = totals.reduce((s, t) => s + t.completedMinutes, 0);
  const insufficient = totals.filter((t) => t.insufficient);
  const semester = semesterOf(await schoolToday(), year);
  const lights = (["green", "yellow", "red", "neutral"] as Light[]).map((l) => ({ l, n: totals.filter((t) => t.light === l).length }));
  const filter = lights.some((x) => x.l === lightFilter) ? (lightFilter as Light) : undefined;
  const shown = filter ? totals.filter((t) => t.light === filter) : totals;
  const yearParam = year.active ? "" : `jahr=${year.id}&`;
  // Bei vielen Schülern zuerst nach Klassen: Übersicht je Klasse, Klick zeigt die Schüler der Klasse
  const classes = byClass(shown);
  const klasse = classFilter === "alle" || classes.some(([c]) => c === classFilter) ? classFilter : undefined;
  const students = klasse && klasse !== "alle" ? shown.filter((t) => (t.className ?? "Ohne Klasse") === klasse) : shown;
  const href = (p: { ampel?: string; klasse?: string }) =>
    `/dashboard?${yearParam}${p.ampel ? `ampel=${p.ampel}&` : ""}${p.klasse ? `klasse=${encodeURIComponent(p.klasse)}` : ""}`;

  return (
    <>
      <PageHeader
        title={`Hallo ${user.firstName}`}
        description={`Schuljahr ${year.name} · Stundenziel ${year.targetHours} h · ${semester}. Semester (2. Semester ab ${formatDate(semester2Start(year))})`}
        actions={
          <>
            <YearSelect years={years} current={year.id} path="/dashboard" />
            <Link href={`/schuljahre/${year.id}`} className={buttonVariants({ variant: "secondary" })}>
              <Settings /> Schuljahr
            </Link>
          </>
        }
      />

      {!mailEnabled() && (
        <Alert tone="warning" className="mb-6">
          E-Mail-Versand ist nicht eingerichtet: Selbst registrierte Schüler werden nicht per Code bestätigt, „Passwort vergessen“
          und Terminabsagen per Mail sind aus. Dafür in Cloudflare die Variablen RESEND_API_KEY und MAIL_FROM setzen (siehe
          docs/DEPLOYMENT.md).
        </Alert>
      )}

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
            <div className="max-h-80 divide-y overflow-y-auto border-t">
              {byClass(insufficient).map(([cls, list]) => (
                <details key={cls} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-foreground/[0.04] sm:px-6 [&::-webkit-details-marker]:hidden">
                    <span className="font-medium">Klasse {cls}</span>
                    <span className="flex items-center gap-2 text-muted-foreground">
                      {list.filter((t) => t.modules === 0).length > 0 && <Badge tone="danger">{list.filter((t) => t.modules === 0).length} ohne Modul</Badge>}
                      <span className="tabular">{list.length} Schüler</span>
                    </span>
                  </summary>
                  <ul className="pb-1">
                    {list.map((t) => (
                      <li key={t.id}>
                        <Link href={`/benutzer/${t.id}`} className="flex items-center justify-between gap-3 py-1.5 pl-9 pr-5 text-sm hover:bg-foreground/[0.04] sm:pr-6">
                          <span>
                            {t.lastName}, {t.firstName}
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
                </details>
              ))}
            </div>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Exporte (CSV)</CardTitle>
          </CardHeader>
          <ul className="border-t py-1">
            {EXPORTS.map(([key, label]) => (
              <li key={key}>
                <a href={`/api/export/${key}?jahr=${year.id}`} className="flex items-center gap-2.5 px-5 py-2 text-sm hover:bg-foreground/[0.04] sm:px-6">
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
            <Link href={href({ klasse })} scroll={false} className={buttonVariants({ size: "sm", variant: filter ? "ghost" : "secondary" })}>
              Alle ({totals.length})
            </Link>
            {lights.map(({ l, n }) => (
              <Link
                key={l}
                href={href({ ampel: l, klasse })}
                scroll={false}
                className={buttonVariants({ size: "sm", variant: filter === l ? "secondary" : "ghost" })}
              >
                {LIGHT_LABELS[l]} ({n})
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <Link href={href({ ampel: filter })} scroll={false} className={buttonVariants({ size: "sm", variant: klasse ? "ghost" : "secondary" })}>
              Nach Klassen
            </Link>
            {classes.map(([cls, list]) => (
              <Link
                key={cls}
                href={href({ ampel: filter, klasse: cls })}
                scroll={false}
                className={buttonVariants({ size: "sm", variant: klasse === cls ? "secondary" : "ghost" })}
              >
                {cls} ({list.length})
              </Link>
            ))}
            <Link href={href({ ampel: filter, klasse: "alle" })} scroll={false} className={buttonVariants({ size: "sm", variant: klasse === "alle" ? "secondary" : "ghost" })}>
              Alle einzeln
            </Link>
          </div>
        </CardHeader>
        {shown.length === 0 ? (
          <CardContent className="text-sm text-muted-foreground">Keine Schüler in dieser Auswahl.</CardContent>
        ) : !klasse ? (
          <Table>
            <THead>
              <TR>
                <TH>Klasse</TH>
                <TH>Schüler</TH>
                <TH>Ø absolviert</TH>
                <TH className="hidden md:table-cell">Zu wenig gebucht</TH>
                <TH className="hidden sm:table-cell">Ampel</TH>
              </TR>
            </THead>
            <TBody>
              {classes.map(([cls, list]) => {
                const avg = list.reduce((sum, t) => sum + t.completedMinutes, 0) / list.length;
                const few = list.filter((t) => t.insufficient).length;
                return (
                  <TR key={cls}>
                    <TD>
                      <Link href={href({ ampel: filter, klasse: cls })} scroll={false} className="font-medium hover:text-primary">
                        {cls}
                      </Link>
                    </TD>
                    <TD className="tabular">{list.length}</TD>
                    <TD className="tabular">{formatHours(Math.round(avg))}</TD>
                    <TD className="tabular hidden md:table-cell">{few > 0 ? <Badge tone="warning">{few}</Badge> : "–"}</TD>
                    <TD className="hidden sm:table-cell">
                      <span className="flex gap-1.5">
                        {(["green", "yellow", "red"] as Light[]).map((l) => {
                          const n = list.filter((t) => t.light === l).length;
                          return n > 0 ? <LightBadge key={l} light={l} quota={null} label={String(n)} /> : null;
                        })}
                      </span>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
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
              {students.map((t) => (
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
