import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, notInArray } from "drizzle-orm";
import { ClipboardCheck, Download, Pencil, Trash2 } from "lucide-react";
import { getDb, schema } from "@/db";
import { canManageModule } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { categoryLabel } from "@/lib/categories";
import { KIND_HINTS, KIND_LABELS } from "@/lib/module-kinds";
import { IconTile, ModuleIconTile } from "@/components/app/icon-tile";
import { enrollmentStats, getCategories, getModule, moduleParticipants, moduleNumbers, moduleSessions, studentClashes, studentLimitBlocks, studentModuleAttendance } from "@/lib/data";
import { canEnroll, creditedMinutes, registrationStatus, semesterOf, undoEnrollDeadline } from "@/lib/rules";
import { utcToZoned } from "@/lib/time";
import { gradeAllowed, gradesLabel } from "@/lib/classes";
import { formatCurrency, formatDate, formatDateTime, formatDayShort, formatHours, formatTime, formatTimeRange, fullName } from "@/lib/utils";
import { deleteSessionAction, staffUnenrollAction } from "@/server/module-actions";
import { ActionButton } from "@/components/app/action-button";
import { FlashToast } from "@/components/app/toast";
import { LightBadge, LightLegend, RegistrationBadge } from "@/components/app/badges";
import { Alert } from "@/components/ui/alert";
import { Disclosure } from "@/components/ui/disclosure";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EnrollButton } from "../enroll-button";
import { UndoEnrollButton } from "../undo-enroll-button";
import { AddSessionForm, StaffEnrollForm } from "./forms";
import { ModuleWhen } from "@/components/app/module-when";
import { rhythmOf } from "@/lib/rhythm";
import { colorClasses, moduleIcon } from "@/lib/icons";
import { getNow } from "@/lib/clock";

export const metadata: Metadata = { title: "Modul" };

const SCHEDULE = { ONCE: "Einmalig", WEEKLY: "Wöchentlich", CUSTOM: "Individuelle Termine" } as const;

export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ angelegt?: string; gespeichert?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const mod = await getModule(id);
  if (!mod) notFound();
  const manage = canManageModule(user, mod);
  const isAdmin = user.role === "ADMIN";
  if (user.role === "TEACHER" && !manage) notFound();

  const nr = (await moduleNumbers(mod.schoolYear)).get(mod.id)?.number;
  const [sessions, participants] = await Promise.all([moduleSessions(mod.id), moduleParticipants(mod.id)]);
  const stats = await enrollmentStats(mod.schoolYearId, manage ? { moduleId: mod.id } : { moduleId: mod.id, studentId: user.id });
  const statsByStudent = new Map(stats.map((s) => [s.studentId, s]));
  const myStats = user.role === "STUDENT" ? statsByStudent.get(user.id) : undefined;
  const isStudent = user.role === "STUDENT";
  const myEnrolledAt = isStudent ? participants.find((p) => p.id === user.id)?.enrolledAt : undefined;
  // Modul nur für bestimmte Klassenstufen: andere Schüler können sich nicht selbst anmelden
  const wrongGrade = isStudent && !gradeAllowed(mod.grades, user.className);
  // Schüler: eigene Anwesenheit je Termin und mögliche Zeitüberschneidung
  const [myAttendance, clash, limited] = isStudent
    ? await Promise.all([
        studentModuleAttendance(mod.id, user.id),
        myStats ? undefined : studentClashes(user.id, mod.schoolYearId).then((c) => c.get(mod.id)),
        myStats ? false : studentLimitBlocks(user.id, mod.schoolYear).then((b) => b.has(mod.id)),
      ])
    : [new Map<string, boolean>(), undefined, false];
  const plannedMinutes = sessions.reduce((sum, s) => sum + creditedMinutes(s.durationMinutes), 0);
  const now = await getNow();
  const today = utcToZoned(new Date(now)).day;
  // Anmeldezeitraum plus Nachmeldung bis kurz vor dem ersten Termin (siehe registrationStatus)
  const reg = { endDate: mod.endDate, registrationStart: mod.registrationStart, registrationEnd: mod.registrationEnd, firstSession: sessions[0]?.startsAt ?? null };
  // Eigene Anmeldung: bis Anmeldeschluss bzw. kurz danach noch selbst zurücknehmbar
  const undo = myStats && myEnrolledAt ? undoEnrollDeadline(myEnrolledAt, mod.registrationEnd, now) : null;
  const { angelegt } = await searchParams;

  const otherStudents = manage
    ? await (await getDb())
        .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName, className: schema.users.className })
        .from(schema.users)
        .where(
          and(
            eq(schema.users.role, "STUDENT"),
            eq(schema.users.active, true),
            // Unterabfrage statt ID-Liste: D1 erlaubt höchstens 100 Parameter pro Abfrage
            notInArray(
              schema.users.id,
              (await getDb()).select({ id: schema.enrollments.studentId }).from(schema.enrollments).where(eq(schema.enrollments.moduleId, mod.id)),
            ),
          ),
        )
        .orderBy(asc(schema.users.className), asc(schema.users.lastName), asc(schema.users.firstName))
    : [];
  const openByClass = new Map<string, number>();
  for (const s of otherStudents) if (s.className) openByClass.set(s.className, (openByClass.get(s.className) ?? 0) + 1);
  const classOptions = [...openByClass]
    .map(([name, open]) => ({ name, open }))
    .sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));

  const categories = await getCategories();
  const cat = categories.find((c) => c.key === mod.category);
  const rhythm = rhythmOf(sessions, now);
  const facts: [string, React.ReactNode][] = [
    [
      "Kategorie",
      <span key="cat" className="inline-flex items-center gap-2">
        <IconTile icon={cat?.icon} color={cat?.color} size="xs" />
        {categoryLabel(categories, mod.category)}
      </span>,
    ],
    ["Art", `${KIND_LABELS[mod.kind]} (${KIND_HINTS[mod.kind]})`],
    [mod.coTeachers.length ? "Lehrpersonen" : "Lehrperson", [mod.teacher, ...mod.coTeachers].map(fullName).join(", ")],
    ...(mod.partner ? ([["Externer Partner", mod.partner]] as [string, string][]) : []),
    ["Zeitraum", `${formatDate(mod.startDate)} – ${formatDate(mod.endDate)}`],
    ["Rhythmus", `${SCHEDULE[mod.schedule]} · ${sessions.length} Termine · ${formatHours(plannedMinutes)}`],
    ["Für", gradesLabel(mod.grades) ? `nur ${gradesLabel(mod.grades)}` : "alle Klassen"],
    ["Ort", mod.location || "–"],
    ["Teilnehmer", `${participants.length} angemeldet · mindestens ${mod.minParticipants}, höchstens ${mod.maxParticipants}`],
    ["Kontakt", mod.contact || "–"],
    ...(mod.costCents ? ([["Kosten", formatCurrency(mod.costCents)]] as [string, string][]) : []),
    ["Anmeldung", mod.registrationStart || mod.registrationEnd
      ? [mod.registrationStart && `ab ${formatDateTime(mod.registrationStart)}`, mod.registrationEnd && `bis ${formatDateTime(mod.registrationEnd)}`].filter(Boolean).join(" ")
      : "jederzeit, bis das Modul vorbei ist"],
    ["Schuljahr", `${mod.schoolYear.name} · ${semesterOf(mod.startDate, mod.schoolYear)}. Semester`],
  ];

  return (
    <>
      <PageHeader
        title={mod.title}
        icon={<ModuleIconTile m={{ title: mod.title, icon: mod.icon, categoryIcon: cat?.icon, color: cat?.color }} size="lg" />}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone="outline">Modul {nr}</Badge>
            <Badge tone={mod.kind === "SOZIAL" ? "success" : "outline"}>{KIND_LABELS[mod.kind]}</Badge>
            <Badge tone="outline">{semesterOf(mod.startDate, mod.schoolYear)}. Semester</Badge>
            <RegistrationBadge status={registrationStatus(reg, today, now)} />
            {gradesLabel(mod.grades) && <Badge tone="primary">nur {gradesLabel(mod.grades)}</Badge>}
          </span>
        }
        actions={
          <>
            {manage && (
              <a href={`/api/export/teilnehmer?modul=${mod.id}`} className={buttonVariants({ variant: "secondary" })}>
                <Download /> Teilnehmerliste
              </a>
            )}
            {manage && (
              <Link href={`/module/${mod.id}/bearbeiten`} className={buttonVariants({ variant: "secondary" })}>
                <Pencil /> Bearbeiten
              </Link>
            )}
            {isStudent && myStats && (undo ? (
              <UndoEnrollButton moduleId={mod.id} until={undo.until} windowEnd={undo.windowEnd} />
            ) : (
              <Badge tone="success">Verbindlich angemeldet</Badge>
            ))}
            {isStudent && !myStats && !clash && !limited && !wrongGrade && canEnroll(reg, today, now) && (
              <EnrollButton moduleId={mod.id} disabled={participants.length >= mod.maxParticipants} hint />
            )}
          </>
        }
      />
      <FlashToast param="angelegt" message={`Modul angelegt mit ${sessions.length} Terminen.`} />
      <FlashToast param="gespeichert" message="Änderungen gespeichert." />
      {isStudent && !myStats && wrongGrade && (
        <Alert tone="info" className="mb-6">
          Dieses Modul gibt es nur für die {gradesLabel(mod.grades)}. Deshalb kannst du dich nicht anmelden.
        </Alert>
      )}
      {clash && !wrongGrade && canEnroll(reg, today, now) && (
        <Alert tone="warning" className="mb-6">
          Die Termine überschneiden sich mit deinem Modul „{clash.otherTitle}“ (z. B. {formatDayShort(new Date(clash.startsAt))}). Deshalb
          kannst du dich nicht selbst anmelden. Bei Fragen hilft dir die Lehrperson.
        </Alert>
      )}
      {limited && !clash && !wrongGrade && canEnroll(reg, today, now) && (
        <Alert tone="warning" className="mb-6">
          Du besuchst in diesem Zeitraum schon {mod.schoolYear.maxParallelModules} Module gleichzeitig. Mehr kannst du dir nicht selbst
          buchen, damit du dich nicht übernimmst. Eintägige Kurse gehen immer. Bei Fragen hilft dir die Lehrperson.
        </Alert>
      )}
      {participants.length > mod.maxParticipants && manage && (
        <Alert tone="warning" className="mb-6">
          Das Modul ist überbucht: {participants.length} Teilnehmer bei höchstens {mod.maxParticipants}.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {rhythm && <ModuleWhen rhythm={rhythm} hsl={colorClasses(moduleIcon({ title: mod.title, icon: mod.icon, categoryIcon: cat?.icon, color: cat?.color }).color).hsl} location={mod.location} today={today} />}
          {mod.description && (
            <Card>
              <CardContent className="whitespace-pre-line pt-5 text-sm leading-relaxed sm:pt-6">{mod.description}</CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Termine</CardTitle>
              {manage && <CardDescription>Anwesenheit kann ab dem Tag des Termins erfasst werden.</CardDescription>}
            </CardHeader>
            {sessions.length === 0 ? (
              <CardContent className="text-sm text-muted-foreground">Noch keine Termine.</CardContent>
            ) : (
              <Table>
                <THead>
                  <TR>
                    <TH>Datum</TH>
                    <TH>Zeit</TH>
                    {(manage || myStats) && <TH>Anwesenheit</TH>}
                    {manage && <TH />}
                  </TR>
                </THead>
                <TBody>
                  {sessions.map((s) => {
                    const reached = utcToZoned(new Date(s.startsAt)).day <= today;
                    return (
                      <TR key={s.id} className={s.startsAt + s.durationMinutes * 60000 < now ? "text-muted-foreground" : undefined}>
                        <TD className="whitespace-nowrap">{formatDayShort(new Date(s.startsAt))}</TD>
                        <TD className="whitespace-nowrap text-muted-foreground">
                          {formatTimeRange(s.startsAt, s.durationMinutes)}
                        </TD>
                        {!manage && myStats && (
                          <TD>
                            {myAttendance.has(s.id) ? (
                              <Badge tone={myAttendance.get(s.id) ? "success" : "danger"}>{myAttendance.get(s.id) ? "anwesend" : "abwesend"}</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">{reached ? "noch nicht erfasst" : "–"}</span>
                            )}
                          </TD>
                        )}
                        {manage && (
                          <TD>
                            {s.recorded > 0 ? (
                              <Badge tone={s.recorded >= participants.length ? "success" : "warning"}>
                                {s.present} von {s.recorded} anwesend
                              </Badge>
                            ) : reached && participants.length ? (
                              <Badge tone="warning">offen</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">–</span>
                            )}
                          </TD>
                        )}
                        {manage && (
                          <TD className="text-right">
                            <span className="inline-flex gap-1">
                              {reached && participants.length > 0 && (
                                <Link
                                  href={`/module/${mod.id}/termin/${s.id}`}
                                  className={buttonVariants({ size: "sm", variant: s.recorded >= participants.length ? "ghost" : "secondary" })}
                                >
                                  {s.recorded >= participants.length ? <Pencil /> : <ClipboardCheck />}
                                  {s.recorded >= participants.length ? "Ändern" : "Erfassen"}
                                </Link>
                              )}
                              {s.recorded === 0 && (
                                <ActionButton
                                  size="sm"
                                  variant="ghost"
                                  aria-label="Termin löschen"
                                  confirm="Löschen?"
                                  action={deleteSessionAction.bind(null, s.id)}
                                >
                                  <Trash2 />
                                </ActionButton>
                              )}
                            </span>
                          </TD>
                        )}
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            )}
            {manage && (
              <details className="group border-t">
                <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-primary hover:bg-foreground/[0.04] sm:px-6 [&::-webkit-details-marker]:hidden">
                  + Termin hinzufügen
                </summary>
                <div className="px-5 pb-5 sm:px-6">
                  <AddSessionForm
                    moduleId={mod.id}
                    defaultFrom={sessions[0] ? formatTime(sessions[0].startsAt) : "09:50"}
                    defaultTo={sessions[0] ? formatTime(sessions[0].startsAt + sessions[0].durationMinutes * 60000) : "14:00"}
                  />
                </div>
              </details>
            )}
          </Card>

          {manage && (
            <Card>
              <CardHeader>
                <CardTitle>Teilnehmer ({participants.length})</CardTitle>
                <CardDescription>
                  <LightLegend />
                </CardDescription>
              </CardHeader>
              {participants.length === 0 ? (
                <CardContent className="text-sm text-muted-foreground">Noch keine Anmeldungen.</CardContent>
              ) : (
                <Table>
                  <THead>
                    <TR>
                      <TH>Name</TH>
                      <TH className="hidden sm:table-cell">Klasse</TH>
                      <TH>Besucht</TH>
                      <TH>Anwesenheit</TH>
                      <TH />
                    </TR>
                  </THead>
                  <TBody>
                    {participants.map((p, i) => {
                      const st = statsByStudent.get(p.id);
                      const newClass = i === 0 || participants[i - 1]!.className !== p.className;
                      return (
                        <Fragment key={p.id}>
                        {newClass && (
                          <TR className="bg-foreground/[0.03] hover:bg-foreground/[0.03]">
                            <TD colSpan={5} className="py-1.5 text-xs font-semibold text-muted-foreground">
                              Klasse {p.className ?? "unbekannt"} · {participants.filter((x) => x.className === p.className).length}
                            </TD>
                          </TR>
                        )}
                        <TR>
                          <TD className="font-medium">
                            {isAdmin ? (
                              <Link href={`/benutzer/${p.id}`} className="hover:text-primary">
                                {p.lastName}, {p.firstName}
                              </Link>
                            ) : (
                              `${p.lastName}, ${p.firstName}`
                            )}
                          </TD>
                          <TD className="hidden sm:table-cell">{p.className ?? "–"}</TD>
                          <TD className="tabular whitespace-nowrap">
                            {formatHours(st?.presentMinutes ?? 0)} / {formatHours(st?.heldMinutes ?? 0)}
                          </TD>
                          <TD>
                            <LightBadge light={st?.light ?? "neutral"} quota={st?.quota ?? null} />
                            {isAdmin && st?.successful && (
                              <a href={`/api/zertifikat/${mod.id}?schueler=${p.id}`} className="ml-2 text-xs font-medium text-primary hover:underline">
                                Zertifikat
                              </a>
                            )}
                          </TD>
                          {manage && (
                            <TD className="text-right">
                              <ActionButton size="sm" variant="ghost" confirm="Austragen?" action={staffUnenrollAction.bind(null, mod.id, p.id)}>
                                Austragen
                              </ActionButton>
                            </TD>
                          )}
                        </TR>
                        </Fragment>
                      );
                    })}
                  </TBody>
                </Table>
              )}
              {manage && (
                // Neues Modul ohne Teilnehmer: Eintragen gleich offen, das ist der nächste Schritt
                <Disclosure className="border-t" defaultOpen={participants.length === 0 || Boolean(angelegt)}>
                  <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-primary hover:bg-foreground/[0.04] sm:px-6 [&::-webkit-details-marker]:hidden">
                    + Schüler eintragen
                  </summary>
                  <div className="px-5 pb-5 sm:px-6">
                  <p className="mb-2 text-xs text-muted-foreground">Jederzeit möglich, auch außerhalb des Anmeldezeitraums und über die Höchstzahl hinaus.</p>
                  <StaffEnrollForm
                    moduleId={mod.id}
                    students={otherStudents.map((s) => ({ id: s.id, label: `${s.lastName}, ${s.firstName}${s.className ? ` (${s.className})` : ""}`, className: s.className }))}
                    classes={classOptions}
                  />
                  </div>
                </Disclosure>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {myStats && (
            <Card>
              <CardHeader>
                <CardTitle>Deine Teilnahme</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Anwesenheitsquote</span>
                  <LightBadge light={myStats.light} quota={myStats.quota} short />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Besucht</span>
                  <span className="tabular font-medium">
                    {formatHours(myStats.presentMinutes)} von {formatHours(myStats.heldMinutes)}
                  </span>
                </div>
                {myStats.successful && (
                  <a href={`/api/zertifikat/${mod.id}`} className={buttonVariants({ className: "w-full" })}>
                    <Download /> Zertifikat (PDF)
                  </a>
                )}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Eckdaten</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
