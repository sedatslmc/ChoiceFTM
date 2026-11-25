import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray, like, ne, or, sql } from "drizzle-orm";
import { ArrowLeft, PartyPopper, Search } from "lucide-react";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { seatCounts } from "@/lib/services/enrollments";
import { formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { AssignStudent, type AssignOption } from "@/components/registration/assign-student";

export const metadata: Metadata = { title: "Nicht ausreichend zugeteilt" };

export default async function UnassignedPage({ searchParams }: { searchParams: Promise<{ jahr?: string; klasse?: string; q?: string }> }) {
  await requirePermission("enrollments.manage");
  const sp = await searchParams;
  const db = getDb();
  const years = await db.select().from(schema.schoolYears).where(ne(schema.schoolYears.status, "ARCHIVED")).orderBy(desc(schema.schoolYears.startDate));
  const year = years.find((y) => y.id === sp.jahr) ?? years.find((y) => y.status === "ACTIVE") ?? years[0];
  if (!year) return null;

  const u = schema.users;
  const p = schema.studentProfiles;
  const e = schema.enrollments;
  const m = schema.modules;
  const t = schema.studentHourTargets;
  const q = sp.q?.trim() ?? "";
  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const kindFilter = year.supportCountsToTarget ? sql`1 = 1` : sql`${m.kind} <> 'SUPPORT'`;

  const target = sql<number>`coalesce((select ${t.targetHours} from ${t} where ${t.studentId} = ${col(u.id)} and ${t.schoolYearId} = ${year.id}), ${year.defaultTargetHours}) * 60`;
  const assigned = sql<number>`coalesce((select sum(${m.totalMinutes}) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} = 'ASSIGNED' and ${kindFilter}), 0)`;
  const pendingCount = sql<number>`(select count(*) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} in ('REGISTERED', 'WAITLISTED'))`;
  const rejectedCount = sql<number>`(select count(*) from ${e} join ${m} on ${m.id} = ${e.moduleId} where ${e.studentId} = ${col(u.id)} and ${m.schoolYearId} = ${year.id} and ${e.status} = 'NOT_ASSIGNED')`;

  const [rows, classes, mods] = await Promise.all([
    db
      .select({ id: u.id, firstName: u.firstName, lastName: u.lastName, className: p.className, target, assigned, pending: pendingCount, rejected: rejectedCount })
      .from(u)
      .leftJoin(p, eq(p.userId, u.id))
      .where(
        and(
          eq(u.role, "STUDENT"),
          eq(u.status, "ACTIVE"),
          sp.klasse ? eq(p.className, sp.klasse) : undefined,
          q ? or(like(u.firstName, pattern), like(u.lastName, pattern), like(sql`${u.firstName} || ' ' || ${u.lastName}`, pattern)) : undefined,
          sql`${assigned} < ${target}`,
        ),
      )
      .orderBy(asc(p.className), asc(u.lastName), asc(u.firstName))
      .limit(500),
    db.selectDistinct({ className: p.className }).from(p).orderBy(asc(p.className)),
    db
      .select({ id: m.id, title: m.title, max: m.maxParticipants, totalMinutes: m.totalMinutes })
      .from(m)
      .where(and(eq(m.schoolYearId, year.id), inArray(m.status, ["OPEN", "CLOSED"])))
      .orderBy(asc(m.title)),
  ]);
  const counts = await seatCounts(mods.map((x) => x.id));
  const options: AssignOption[] = mods.map((x) => {
    const free = x.max - (counts.get(x.id)?.assigned ?? 0);
    return { id: x.id, label: `${x.title} · ${formatHours(x.totalMinutes)} · ${free > 0 ? `${free} frei` : "voll"}` };
  });

  return (
    <>
      <Link href={`/admin/anmeldungen?jahr=${year.id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Anmeldungen & Zuteilung
      </Link>
      <PageHeader
        title="Nicht ausreichend zugeteilt"
        description={`Schüler, deren zugeordnete Module im Schuljahr ${year.name} das Stundenziel noch nicht abdecken${year.supportCountsToTarget ? "" : " (ohne Förderstunde)"}.`}
      />
      <Card>
        <form className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center" role="search">
          <input type="hidden" name="jahr" value={year.id} />
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Name suchen …" className="pl-9" aria-label="Suche" />
          </div>
          <div className="flex gap-3">
            <Select name="klasse" defaultValue={sp.klasse ?? ""} aria-label="Klasse" className="sm:w-36">
              <option value="">Alle Klassen</option>
              {classes.map((c) => (
                <option key={c.className} value={c.className}>
                  {c.className}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">
              Filtern
            </Button>
          </div>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={PartyPopper} title="Alle versorgt" description="Alle Schüler (im Filter) haben genügend Module zugeordnet." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Schüler</TH>
                <TH className="text-right">Zugeordnet</TH>
                <TH className="text-right">Fehlt</TH>
                <TH>Stand</TH>
                <TH>Zuordnen</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <Link href={`/admin/benutzer/${r.id}`} className="font-medium hover:text-primary">
                      {r.lastName}, {r.firstName}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{r.className ?? "–"}</span>
                  </TD>
                  <TD className="text-right tabular">{formatHours(Number(r.assigned))}</TD>
                  <TD className="text-right tabular font-medium">{formatHours(Number(r.target) - Number(r.assigned))}</TD>
                  <TD>
                    <div className="flex flex-wrap gap-1">
                      {Number(r.assigned) === 0 && Number(r.pending) === 0 && <Badge tone="danger">Keine Anmeldung</Badge>}
                      {Number(r.pending) > 0 && <Badge tone="warning">{r.pending} offen/Warteliste</Badge>}
                      {Number(r.rejected) > 0 && <Badge tone="neutral">{r.rejected} nicht zugeteilt</Badge>}
                    </div>
                  </TD>
                  <TD>
                    <AssignStudent studentId={r.id} options={options} compact />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <div className="border-t px-4 py-3 text-sm text-muted-foreground tabular">{rows.length} Schüler</div>
      </Card>
    </>
  );
}
