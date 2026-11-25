import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, ClipboardCheck, Pencil, Users } from "lucide-react";
import { asc, eq, sql } from "drizzle-orm";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getManageableModule } from "@/lib/services/modules";
import { seatCounts } from "@/lib/services/enrollments";
import { MODULE_BLOCK_LABELS, MODULE_KIND_LABELS, MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { SCHEDULE_LABELS } from "@/lib/services/schedule";
import { PARTICIPANT_DEFAULTS } from "@/lib/validation/modules";
import { CATEGORY_BADGE } from "@/lib/category-colors";
import { utcToZoned } from "@/lib/time";
import { cn, formatCurrency, formatDate, formatHours, formatTime, formatWeekday, fullName } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { SessionManager, type SessionRow } from "@/components/modules/session-manager";
import { DeleteModule } from "@/components/modules/delete-module";

export const metadata: Metadata = { title: "Modul" };

export default async function ModulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ angelegt?: string }> }) {
  const user = await requirePermission("modules.createOwn");
  const { id } = await params;
  const { angelegt } = await searchParams;
  const mod = await getManageableModule(id, user);
  if (!mod) notFound();
  const isAdmin = user.role === "ADMIN";

  const s = schema.moduleSessions;
  const a = schema.attendances;
  const sessions = await getDb()
    .select({
      id: s.id,
      startsAt: s.startsAt,
      durationMinutes: s.durationMinutes,
      location: s.location,
      cancelled: s.cancelled,
      hasAttendance: sql<number>`exists (select 1 from ${a} where ${a.sessionId} = ${col(s.id)})`,
    })
    .from(s)
    .where(eq(s.moduleId, id))
    .orderBy(asc(s.startsAt));

  const seats = (await seatCounts([id])).get(id)!;
  const now = Date.now();
  const rows: SessionRow[] = sessions.map((x) => ({
    id: x.id,
    day: utcToZoned(x.startsAt).day,
    weekday: formatWeekday(x.startsAt),
    dateLabel: formatDate(x.startsAt),
    timeLabel: `${formatTime(x.startsAt)}–${formatTime(new Date(x.startsAt.getTime() + x.durationMinutes * 60000))}`,
    hoursLabel: formatHours(x.durationMinutes),
    location: x.location,
    cancelled: x.cancelled,
    past: x.startsAt.getTime() + x.durationMinutes * 60000 < now,
    hasAttendance: Boolean(x.hasAttendance),
  }));

  const supervisors = [...mod.supervisors].sort((p, q) => Number(q.isLead) - Number(p.isLead));
  const staffNeeded = Math.ceil(mod.maxParticipants / PARTICIPANT_DEFAULTS.studentsPerTeacher);
  const canEditSessions = mod.schoolYear.status !== "ARCHIVED";

  const facts: [string, React.ReactNode][] = [
    ["Art", MODULE_KIND_LABELS[mod.kind]],
    ["Block", MODULE_BLOCK_LABELS[mod.block]],
    ["Rhythmus", SCHEDULE_LABELS[mod.scheduleType]],
    ["Zeitraum", `${formatDate(mod.startDate)}${mod.endDate && mod.endDate !== mod.startDate ? ` – ${formatDate(mod.endDate)}` : ""}`],
    ["Gesamtumfang", <span key="u" className="tabular">{formatHours(mod.totalMinutes)}</span>],
    ["Pro Termin", <span key="p" className="tabular">{formatHours(mod.minutesPerSession)}, ab {mod.defaultStartTime} Uhr</span>],
    ["Ort", mod.location || "–"],
    ["Teilnehmer", <span key="t" className="tabular">{mod.minParticipants}–{mod.maxParticipants}{mod.minParticipantsException ? " (Ausnahme genehmigt)" : ""}</span>],
    ["Anbieter", mod.provider?.name ?? "Schule"],
    ["Kontakt", mod.contact || "–"],
    ["Kosten", mod.costCents ? formatCurrency(mod.costCents) : "Kostenlos"],
    ["Erfolgskriterium", `mind. ${mod.successMinAttendance} % Anwesenheit`],
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/module" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {isAdmin ? "Alle Module" : "Meine Module"}
      </Link>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="mb-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="tabular">Modul #{mod.number}</span>
            <span>·</span>
            <span>Schuljahr {mod.schoolYear.name}</span>
            {mod.category && <span className={cn("rounded px-1.5 py-px text-xs font-medium", CATEGORY_BADGE[mod.category.color])}>{mod.category.name}</span>}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{mod.title}</h1>
            <Badge tone={MODULE_STATUS_TONES[mod.status]} dot={mod.status === "OPEN"}>
              {MODULE_STATUS_LABELS[mod.status]}
            </Badge>
          </div>
        </div>
        <Link href={`/module/${id}/bearbeiten`} className={buttonVariants({ variant: "secondary", className: "shrink-0" })}>
          <Pencil /> Bearbeiten
        </Link>
      </div>

      {angelegt && (
        <Alert tone="success" className="mb-6">
          Modul angelegt{rows.length ? ` mit ${rows.length} Terminen` : ""}.{" "}
          {isAdmin ? "Setze den Status auf „Anmeldung offen“, sobald Schüler es sehen sollen." : "Es ist als Entwurf gespeichert und wird von der Administration freigegeben."}
        </Alert>
      )}
      {mod.status === "DRAFT" && !angelegt && !isAdmin && (
        <Alert className="mb-6">Dieses Modul ist ein Entwurf und für Schüler noch nicht sichtbar. Die Freigabe erfolgt durch die Administration.</Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Überblick</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {mod.description ? <p className="whitespace-pre-line text-sm leading-relaxed">{mod.description}</p> : <p className="text-sm text-muted-foreground">Keine Beschreibung.</p>}
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-dashed pb-2 sm:block sm:border-0 sm:pb-0">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium sm:text-left">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <SessionManager
            moduleId={id}
            sessions={rows}
            canEdit={canEditSessions}
            defaultTime={mod.defaultStartTime}
            defaultHours={String(Math.round((mod.minutesPerSession / 60) * 100) / 100).replace(".", ",")}
          />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Betreuung</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="space-y-3">
                {supervisors.map((sv) => (
                  <li key={sv.userId} className="flex items-center gap-3">
                    <Avatar user={sv.user} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{fullName(sv.user)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{sv.user.email}</span>
                    </span>
                    {sv.isLead && <Badge tone="primary">Leitung</Badge>}
                  </li>
                ))}
              </ul>
              {supervisors.length < staffNeeded && (
                <Alert tone="warning">
                  Bei bis zu {mod.maxParticipants} Teilnehmern werden {staffNeeded} Betreuungspersonen empfohlen (1 je {PARTICIPANT_DEFAULTS.studentsPerTeacher} Schüler).
                </Alert>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Teilnehmer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center text-sm tabular">
                <div className="rounded-lg bg-muted/50 py-2">
                  <p className={cn("text-lg font-semibold", seats.assigned > mod.maxParticipants && "text-danger")}>
                    {seats.assigned}/{mod.maxParticipants}
                  </p>
                  <p className="text-xs text-muted-foreground">zugeordnet</p>
                </div>
                <div className="rounded-lg bg-muted/50 py-2">
                  <p className="text-lg font-semibold">{seats.registered}</p>
                  <p className="text-xs text-muted-foreground">offen</p>
                </div>
                <div className="rounded-lg bg-muted/50 py-2">
                  <p className="text-lg font-semibold">{seats.waitlisted}</p>
                  <p className="text-xs text-muted-foreground">Warteliste</p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Link href={`/module/${id}/teilnehmer`} className={buttonVariants({ variant: "secondary", className: "w-full" })}>
                  <Users /> Teilnehmer
                </Link>
                <Link href={`/module/${id}/anwesenheit`} className={buttonVariants({ variant: "secondary", className: "w-full" })}>
                  <ClipboardCheck /> Anwesenheit
                </Link>
                <Link href={`/module/${id}/abschluss`} className={buttonVariants({ variant: "secondary", className: "w-full sm:col-span-2 lg:col-span-1 xl:col-span-2" })}>
                  <Award /> Abschluss & Zertifikate
                </Link>
              </div>
            </CardContent>
          </Card>
          {isAdmin && <DeleteModule id={id} />}
        </div>
      </div>
    </div>
  );
}
