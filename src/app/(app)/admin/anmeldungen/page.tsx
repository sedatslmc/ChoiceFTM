import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { ArrowRight, ClipboardList, GraduationCap, Hourglass, UserX } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { ALLOCATION_MODE_LABELS } from "@/lib/enrollments-ui";
import { MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { listPhases, seatCounts } from "@/lib/services/enrollments";
import { utcToZoned } from "@/lib/time";
import { cn, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { PhaseManager, type PhaseRow } from "@/components/registration/phase-manager";
import { AllocationActions } from "@/components/registration/allocation-actions";

export const metadata: Metadata = { title: "Anmeldungen & Zuteilung" };

export default async function RegistrationPage({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  await requirePermission("enrollments.manage");
  const { jahr } = await searchParams;
  const db = getDb();
  const years = await db.select().from(schema.schoolYears).where(ne(schema.schoolYears.status, "ARCHIVED")).orderBy(desc(schema.schoolYears.startDate));
  const year = years.find((y) => y.id === jahr) ?? years.find((y) => y.status === "ACTIVE") ?? years[0];

  if (!year) {
    return (
      <>
        <PageHeader title="Anmeldungen & Zuteilung" />
        <Card>
          <EmptyState icon={ClipboardList} title="Kein Schuljahr" description="Lege zuerst ein Schuljahr an." />
        </Card>
      </>
    );
  }

  const m = schema.modules;
  const e = schema.enrollments;
  const [phases, modules, [studentRow], [assignedRow], [noneRow]] = await Promise.all([
    listPhases(year.id),
    db
      .select({ id: m.id, number: m.number, title: m.title, status: m.status, min: m.minParticipants, max: m.maxParticipants })
      .from(m)
      .where(and(eq(m.schoolYearId, year.id), ne(m.status, "INACTIVE")))
      .orderBy(asc(m.title)),
    db.select({ n: sql<number>`count(*)` }).from(schema.users).where(and(eq(schema.users.role, "STUDENT"), eq(schema.users.status, "ACTIVE"))),
    db
      .select({ n: sql<number>`count(distinct ${e.studentId})` })
      .from(e)
      .innerJoin(m, eq(m.id, e.moduleId))
      .where(and(eq(m.schoolYearId, year.id), eq(e.status, "ASSIGNED"))),
    db
      .select({ n: sql<number>`count(*)` })
      .from(schema.users)
      .where(
        and(
          eq(schema.users.role, "STUDENT"),
          eq(schema.users.status, "ACTIVE"),
          sql`not exists (select 1 from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${schema.users.id} and ${m.schoolYearId} = ${year.id} and ${inArray(e.status, ["REGISTERED", "ASSIGNED", "WAITLISTED"])})`,
        ),
      ),
  ]);
  const counts = await seatCounts(modules.map((x) => x.id));
  const totals = [...counts.values()].reduce((a, c) => ({ registered: a.registered + c.registered, waitlisted: a.waitlisted + c.waitlisted }), { registered: 0, waitlisted: 0 });
  const open = phases.some((p) => p.state === "OPEN");

  const phaseRows: PhaseRow[] = phases.map((p) => {
    const o = utcToZoned(p.opensAt);
    const c = utcToZoned(p.closesAt);
    return {
      id: p.id,
      name: p.name,
      state: p.state,
      opensDay: o.day,
      opensTime: o.time,
      closesDay: c.day,
      closesTime: c.time,
      label: `${formatDateTime(p.opensAt)} – ${formatDateTime(p.closesAt)}`,
    };
  });

  return (
    <>
      <PageHeader
        title="Anmeldungen & Zuteilung"
        description={
          <>
            Schuljahr {year.name} · {ALLOCATION_MODE_LABELS[year.allocationMode]} · Warteliste {year.waitlistEnabled ? "aktiv" : "aus"} · Selbstabmeldung{" "}
            {year.allowSelfWithdrawal ? "erlaubt" : "nicht erlaubt"} ·{" "}
            <Link href={`/admin/schuljahre/${year.id}`} className="font-medium text-primary hover:underline">
              ändern
            </Link>
          </>
        }
        actions={
          years.length > 1 && (
            <div className="flex gap-1 rounded-lg border bg-surface p-1 text-sm shadow-card">
              {years.map((y) => (
                <Link
                  key={y.id}
                  href={`/admin/anmeldungen?jahr=${y.id}`}
                  className={cn("rounded-md px-3 py-1.5 font-medium", y.id === year.id ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  {y.name}
                </Link>
              ))}
            </div>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Aktive Schüler" value={Number(studentRow?.n ?? 0)} icon={GraduationCap} />
        <StatCard label="Mit Zuteilung" value={Number(assignedRow?.n ?? 0)} icon={ClipboardList} hint="mindestens ein Modul" />
        <StatCard label="Ohne Anmeldung" value={Number(noneRow?.n ?? 0)} icon={UserX} />
        <StatCard label="Offen / Warteliste" value={`${totals.registered} / ${totals.waitlisted}`} icon={Hourglass} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle>Belegung der Module</CardTitle>
            <Link href={`/admin/anmeldungen/nicht-zugeteilt?jahr=${year.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Nicht ausreichend zugeteilt <ArrowRight />
            </Link>
          </CardHeader>
          {modules.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Keine Module" description="In diesem Schuljahr gibt es noch keine aktiven Module." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Modul</TH>
                  <TH>Belegung</TH>
                  <TH className="text-right">Offen</TH>
                  <TH className="text-right">Warteliste</TH>
                </tr>
              </THead>
              <TBody>
                {modules.map((mod) => {
                  const c = counts.get(mod.id)!;
                  const pct = Math.min(100, Math.round((c.assigned / Math.max(1, mod.max)) * 100));
                  const below = c.assigned < mod.min;
                  return (
                    <TR key={mod.id} className="relative">
                      <TD>
                        <Link href={`/module/${mod.id}/teilnehmer`} className="block after:absolute after:inset-0">
                          <span className="block font-medium">{mod.title}</span>
                          <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                            #{mod.number}
                            <Badge tone={MODULE_STATUS_TONES[mod.status]} className="px-1.5 py-0">
                              {MODULE_STATUS_LABELS[mod.status]}
                            </Badge>
                          </span>
                        </Link>
                      </TD>
                      <TD className="min-w-40">
                        <div className="flex items-center justify-between text-xs tabular">
                          <span className={cn("font-medium", c.assigned > mod.max && "text-danger")}>
                            {c.assigned} / {mod.max}
                          </span>
                          {below && <span className="text-warning">min. {mod.min}</span>}
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className={cn("h-full rounded-full", below ? "bg-warning" : "bg-success")} style={{ width: `${pct}%` }} />
                        </div>
                      </TD>
                      <TD className="text-right tabular">{c.registered || "–"}</TD>
                      <TD className="text-right tabular">{c.waitlisted || "–"}</TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          )}
        </Card>
        <div className="space-y-6">
          <PhaseManager schoolYearId={year.id} phases={phaseRows} />
          <AllocationActions schoolYearId={year.id} phaseOpen={open} pending={totals.registered} />
        </div>
      </div>
    </>
  );
}
