import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { ChevronRight, ClipboardCheck, PartyPopper } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { openAttendanceSessions } from "@/lib/services/attendance";
import { addDays, todayInSchool, zonedToUtc } from "@/lib/time";
import { formatDate, formatTime, formatWeekday } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Anwesenheit" };

export default async function AttendanceOverviewPage() {
  const user = await requirePermission("attendance.recordOwn");
  const today = todayInSchool();
  const db = getDb();
  const s = schema.moduleSessions;
  const m = schema.modules;
  const [open, todays] = await Promise.all([
    openAttendanceSessions(user, 100),
    db
      .select({ id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, moduleId: m.id, title: m.title })
      .from(s)
      .innerJoin(m, eq(m.id, s.moduleId))
      .where(
        and(
          eq(s.cancelled, false),
          gte(s.startsAt, zonedToUtc(today, "00:00")),
          lt(s.startsAt, zonedToUtc(addDays(today, 1), "00:00")),
          user.role === "ADMIN"
            ? undefined
            : inArray(m.id, db.select({ id: schema.moduleSupervisors.moduleId }).from(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.userId, user.id))),
        ),
      )
      .orderBy(asc(s.startsAt)),
  ]);

  const row = (x: { id: string; moduleId: string; title: string; startsAt: Date }, badge: React.ReactNode) => (
    <li key={x.id}>
      <Link href={`/module/${x.moduleId}/anwesenheit/${x.id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/50">
        <div className="w-28 shrink-0 text-sm tabular">
          <span className="block font-medium">
            {formatWeekday(x.startsAt)}, {formatDate(x.startsAt).slice(0, 6)}
          </span>
          <span className="block text-xs text-muted-foreground">{formatTime(x.startsAt)} Uhr</span>
        </div>
        <span className="min-w-0 flex-1 truncate font-medium">{x.title}</span>
        {badge}
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
    </li>
  );

  return (
    <>
      <PageHeader title="Anwesenheit" description="Anwesenheitslisten pro Termin. Offene Listen sind vergangene Termine, bei denen noch Einträge fehlen." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Heute</CardTitle>
          </CardHeader>
          {todays.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Heute keine Termine.</p>
          ) : (
            <ul className="divide-y border-t">{todays.map((t) => row(t, null))}</ul>
          )}
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Offene Anwesenheitslisten</CardTitle>
            <span className="text-sm text-muted-foreground tabular">{open.length}</span>
          </CardHeader>
          {open.length === 0 ? (
            <EmptyState icon={PartyPopper} title="Alles erfasst" description="Für alle vergangenen Termine ist die Anwesenheit vollständig." />
          ) : (
            <ul className="divide-y border-t">
              {open.map((o) =>
                row(
                  o,
                  <Badge tone="warning" className="tabular">
                    {o.recorded}/{o.assigned}
                  </Badge>,
                ),
              )}
            </ul>
          )}
        </Card>
      </div>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
        <ClipboardCheck className="size-4" /> Die Übersicht je Modul mit Quoten und Ampel findest du im Modul unter „Anwesenheit“.
      </p>
    </>
  );
}
