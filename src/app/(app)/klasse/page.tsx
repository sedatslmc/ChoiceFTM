import { cohortOf, gradeAllowed } from "@/lib/classes";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, GraduationCap } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStarts, getActiveYear, headedClasses, listModules, studentTotals } from "@/lib/data";
import { schoolToday } from "@/lib/clock";
import { formatDate } from "@/lib/utils";
import { AssignForm } from "./assign-form";
import { enrollmentSemester, lightCount, runsInSemester, type Light, type Semester } from "@/lib/rules";
import { formatHours } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Meine Klasse" };

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Klassenvorstand: Stunden, Anwesenheit und Zuteilung aller Schüler der eigenen Klasse auf einer Seite. */
export default async function ClassPage({ searchParams }: { searchParams: Promise<{ klasse?: string; semester?: string }> }) {
  const user = await requireUser("TEACHER");
  const headed = await headedClasses(user.id);
  if (!headed.length) redirect("/dashboard");
  const params = await searchParams;
  const klasse = headed.includes(params.klasse ?? "") ? params.klasse! : headed[0]!;
  const year = await getActiveYear();
  if (!year)
    return (
      <Card>
        <EmptyState icon={GraduationCap} title={`Klasse ${klasse}`} description="Sobald die Administration ein Schuljahr anlegt, erscheint hier die Übersicht deiner Klasse." />
      </Card>
    );

  const students = (await studentTotals(year)).filter((t) => t.className === klasse);
  const insufficient = students.filter((t) => t.insufficient);
  const noModule = students.filter((t) => t.modules === 0).length;
  const avg = students.length ? students.reduce((s, t) => s + t.completedMinutes, 0) / students.length : 0;
  const lights = (["green", "yellow", "red"] as Light[]).map((l) => ({ l, n: students.filter((t) => t.light === l).length }));

  // Wer hat sich für das Semester, in dem gerade angemeldet wird, noch nicht angemeldet?
  // Der Klassenvorstand teilt diese Schüler einem Modul mit freien Plätzen zu.
  const today = await schoolToday();
  const semester: Semester = params.semester === "1" || params.semester === "2" ? (Number(params.semester) as Semester) : enrollmentSemester(today, year);
  const [modules, starts] = await Promise.all([listModules(year.id), enrollmentStarts(year.id)]);
  const enrolledInSemester = new Set(starts.filter((e) => runsInSemester(e, semester, year)).map((e) => e.studentId));
  const missing = students.filter((t) => !enrolledInSemester.has(t.id));
  const freeModules = modules
    .filter((m) => runsInSemester(m, semester, year) && m.endDate >= today && m.enrolled < m.maxParticipants && gradeAllowed(m.grades, klasse))
    .map((m) => ({ id: m.id, label: `${m.title} (${formatDate(m.startDate)}, ${m.maxParticipants - m.enrolled} frei)` }));
  const semesterLink = (n: Semester) => `/klasse?${new URLSearchParams({ klasse, semester: String(n) })}`;

  return (
    <>
      <PageHeader
        title={`Klasse ${klasse}`}
        description={`Jahrgang ${cohortOf(klasse, year.endDate) ?? "–"} · Du bist Klassenvorstand · Schuljahr ${year.name} · Stundenziel ${year.targetHours} h`}
        actions={
          <a href={`/api/export/stunden?klasse=${encodeURIComponent(klasse)}`} className={buttonVariants({ variant: "secondary" })}>
            <Download /> Export (CSV)
          </a>
        }
      />

      {headed.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-1.5">
          {headed.map((c) => (
            <Link key={c} href={`/klasse?klasse=${encodeURIComponent(c)}`} className={buttonVariants({ size: "sm", variant: c === klasse ? "secondary" : "ghost" })}>
              {c}
            </Link>
          ))}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Schüler" value={students.length} />
        <Stat label="Ø absolviert" value={formatHours(Math.round(avg))} hint={`Ziel ${year.targetHours} h`} />
        <Stat label="Zu wenig gebucht" value={insufficient.length} hint={`unter ${year.targetHours} h`} />
        <Stat label="Ohne Modul" value={noModule} />
      </div>

      <Card className="mb-6">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>
                {missing.length === 0 ? `Alle für das ${semester}. Semester angemeldet` : `Ohne Anmeldung im ${semester}. Semester: ${missing.length}`}
              </CardTitle>
              <CardDescription>
                {missing.length === 0
                  ? "Jeder Schüler deiner Klasse hat mindestens ein Modul, das in diesem Semester läuft."
                  : "Diese Schüler haben sich nicht angemeldet. Nach dem Gespräch kannst du sie hier einem Modul mit freien Plätzen zuteilen."}
              </CardDescription>
            </div>
            <div className="flex gap-1.5" role="group" aria-label="Semester">
              {([1, 2] as Semester[]).map((n) => (
                <Link key={n} href={semesterLink(n)} className={buttonVariants({ size: "sm", variant: n === semester ? "secondary" : "ghost" })}>
                  {n}. Semester
                </Link>
              ))}
            </div>
          </div>
        </CardHeader>
        {missing.length > 0 && (
          <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
            {missing.map((t) => (
              <li key={t.id} className="grid gap-2 px-5 py-3 sm:grid-cols-[14rem_1fr] sm:items-center sm:px-6">
                <Link href={`/klasse/${t.id}`} className="text-sm font-medium hover:text-primary">
                  {t.lastName}, {t.firstName}
                </Link>
                <AssignForm studentId={t.id} name={`${t.firstName} ${t.lastName}`} modules={freeModules} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Schüler</CardTitle>
          <CardDescription>
            <span className="mb-1 flex flex-wrap gap-1.5">
              {lights.map(({ l, n }) => (
                <LightBadge key={l} light={l} quota={null} label={lightCount(l, n)} />
              ))}
            </span>
            Klick auf einen Namen zeigt Module und Anwesenheit; dort kannst du eintragen und ein neues Passwort setzen.
          </CardDescription>
        </CardHeader>
        {students.length === 0 ? (
          <CardContent className="text-sm text-muted-foreground">In dieser Klasse sind noch keine Schüler registriert.</CardContent>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH className="hidden sm:table-cell">Module</TH>
                <TH className="hidden md:table-cell">Gebucht</TH>
                <TH>Absolviert</TH>
                <TH className="hidden md:table-cell">Offen</TH>
                <TH>Anwesenheit</TH>
              </TR>
            </THead>
            <TBody>
              {students.map((t) => (
                <TR key={t.id}>
                  <TD>
                    <Link href={`/klasse/${t.id}`} className="font-medium hover:text-primary">
                      {t.lastName}, {t.firstName}
                    </Link>
                  </TD>
                  <TD className="tabular hidden sm:table-cell">{t.modules === 0 ? <Badge tone="danger">kein Modul</Badge> : t.modules}</TD>
                  <TD className="tabular hidden md:table-cell">
                    {formatHours(t.plannedMinutes)} {t.insufficient && t.modules > 0 && <Badge tone="warning">zu wenig</Badge>}
                  </TD>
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
