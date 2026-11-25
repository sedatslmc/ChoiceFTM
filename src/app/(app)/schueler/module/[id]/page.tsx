import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { getOpenPhase } from "@/lib/services/enrollments";
import { listCatalog } from "@/lib/services/catalog";
import { CATEGORY_BADGE } from "@/lib/category-colors";
import { MODULE_KIND_LABELS } from "@/lib/modules-ui";
import { SCHEDULE_LABELS } from "@/lib/services/schedule";
import { cn, formatCurrency, formatDate, formatHours, formatTime, formatWeekday } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EnrollButton } from "@/components/registration/enroll-button";

export const metadata: Metadata = { title: "Modul" };

export default async function StudentModulePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("modules.browse");
  const { id } = await params;
  const year = await getActiveSchoolYear();
  if (!year) notFound();
  const [[mod], phase, sessions] = await Promise.all([
    listCatalog(year.id, user.id, id),
    getOpenPhase(year.id),
    getDb().select().from(schema.moduleSessions).where(eq(schema.moduleSessions.moduleId, id)).orderBy(asc(schema.moduleSessions.startsAt)),
  ]);
  if (!mod) notFound();
  const registrationOpen = Boolean(phase) && mod.status === "OPEN";

  const facts: [string, string][] = [
    ["Rhythmus", SCHEDULE_LABELS[mod.scheduleType]],
    ["Zeitraum", `${formatDate(mod.startDate)}${mod.endDate && mod.endDate !== mod.startDate ? ` – ${formatDate(mod.endDate)}` : ""}`],
    ["Umfang", `${formatHours(mod.totalMinutes)} in ${mod.sessionCount} Terminen`],
    ["Ort", mod.location || "–"],
    ["Betreuung", mod.supervisors.join(", ") || "–"],
    ["Anbieter", mod.providerName ?? "Schule"],
    ["Plätze", mod.free > 0 ? `${mod.free} von ${mod.max} frei` : `ausgebucht (${mod.max} Plätze)`],
    ["Kostenbeitrag", mod.costCents ? formatCurrency(mod.costCents) : "keiner"],
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/schueler/module" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Module
      </Link>
      <div className="mb-6">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {mod.categoryName && <span className={cn("rounded px-1.5 py-px text-xs font-medium", CATEGORY_BADGE[mod.categoryColor ?? "slate"])}>{mod.categoryName}</span>}
          <span>{MODULE_KIND_LABELS[mod.kind]}</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{mod.title}</h1>
      </div>

      <Card className="mb-6">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="text-sm">
            <p className="font-medium">{registrationOpen ? "Anmeldung offen" : "Anmeldung geschlossen"}</p>
            <p className="text-muted-foreground">
              {registrationOpen ? "Die Anmeldung ist verbindlich. Änderungen danach nur über die Administration." : "Eine Anmeldung ist im Moment nicht möglich."}
            </p>
          </div>
          <EnrollButton
            moduleId={mod.id}
            status={mod.myStatus}
            registrationOpen={registrationOpen}
            full={mod.free === 0}
            waitlistEnabled={year.waitlistEnabled}
            canWithdraw={year.allowSelfWithdrawal && Boolean(phase)}
            className="shrink-0"
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader>
            <CardTitle>Beschreibung</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="whitespace-pre-line text-sm leading-relaxed">{mod.description || "Keine Beschreibung."}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Termine</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[28rem] overflow-y-auto p-0">
            <ul className="divide-y border-t text-sm">
              {sessions.map((s) => (
                <li key={s.id} className={cn("flex justify-between gap-3 px-5 py-2.5 tabular", s.cancelled && "text-muted-foreground line-through")}>
                  <span>
                    {formatWeekday(s.startsAt)}, {formatDate(s.startsAt)}
                  </span>
                  <span className="text-muted-foreground">
                    {formatTime(s.startsAt)}–{formatTime(s.endsAt)}
                  </span>
                </li>
              ))}
              {sessions.length === 0 && <li className="px-5 py-3 text-muted-foreground">Termine folgen.</li>}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
