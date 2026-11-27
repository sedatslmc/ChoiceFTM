import type { Metadata } from "next";
import Link from "next/link";
import { Award, ListChecks } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { enrollmentStats, getYears, yearFromParam } from "@/lib/data";
import { openMinutes, quota, trafficLight } from "@/lib/rules";
import { formatDate, formatHours } from "@/lib/utils";
import { LightBadge } from "@/components/app/badges";
import { YearSelect } from "@/components/app/year-select";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Meine Module" };

export default async function MyModulesPage({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const user = await requireUser("STUDENT");
  const year = await yearFromParam((await searchParams).jahr);
  if (!year) return <PageHeader title="Meine Module" />;
  const stats = await enrollmentStats(year.id, { studentId: user.id });
  const completed = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const held = stats.reduce((s, r) => s + r.heldMinutes, 0);
  const q = quota(completed, held);

  return (
    <>
      <PageHeader
        title="Meine Module"
        description={`Schuljahr ${year.name} · Stundenziel ${year.targetHours} h`}
        actions={<YearSelect years={await getYears()} current={year.id} path="/meine-module" />}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Absolviert" value={formatHours(completed)} />
        <StatCard label="Offen" value={formatHours(openMinutes(year.targetHours, completed))} />
        <StatCard label="Gebucht" value={formatHours(stats.reduce((s, r) => s + r.plannedMinutes, 0))} />
        <StatCard label="Quote gesamt" value={q === null ? "–" : `${q} %`} hint={<LightBadge light={trafficLight(q)} quota={q} />} />
      </div>
      <Card>
        {stats.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="Noch keine Module"
            action={
              <Link href="/module" className={buttonVariants()}>
                Zum Modulangebot
              </Link>
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Modul</TH>
                <TH>Besucht</TH>
                <TH>Quote</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {stats.map((s) => (
                <TR key={s.moduleId}>
                  <TD>
                    <Link href={`/module/${s.moduleId}`} className="font-medium hover:text-primary">
                      {s.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {s.teacherName} · {formatDate(s.startDate)} – {formatDate(s.endDate)}
                    </p>
                  </TD>
                  <TD className="tabular whitespace-nowrap">
                    {formatHours(s.presentMinutes)} / {formatHours(s.plannedMinutes)}
                  </TD>
                  <TD>
                    <LightBadge light={s.light} quota={s.quota} />
                  </TD>
                  <TD>
                    {s.successful ? (
                      <a href={`/api/zertifikat/${s.moduleId}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                        <Award /> Zertifikat
                      </a>
                    ) : s.finished ? (
                      <Badge tone="danger">nicht bestanden</Badge>
                    ) : (
                      <Badge>läuft</Badge>
                    )}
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
