import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { ChevronRight, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { seatCounts } from "@/lib/services/enrollments";
import { MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Teilnehmer" };

/** Übersicht für Lehrpersonen: Belegung aller eigenen Module im aktiven Schuljahr. */
export default async function ParticipantsOverviewPage() {
  const user = await requirePermission("modules.createOwn");
  const year = await getActiveSchoolYear();
  const db = getDb();
  const m = schema.modules;
  const mods = year
    ? await db
        .select({ id: m.id, number: m.number, title: m.title, status: m.status, min: m.minParticipants, max: m.maxParticipants })
        .from(m)
        .where(
          and(
            eq(m.schoolYearId, year.id),
            ne(m.status, "INACTIVE"),
            user.role === "ADMIN"
              ? undefined
              : inArray(m.id, db.select({ id: schema.moduleSupervisors.moduleId }).from(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.userId, user.id))),
          ),
        )
        .orderBy(asc(m.title))
    : [];
  const counts = await seatCounts(mods.map((x) => x.id));

  return (
    <>
      <PageHeader title="Teilnehmer" description={year ? `Belegung deiner Module im Schuljahr ${year.name}.` : "Kein aktives Schuljahr."} />
      {mods.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="Keine Module" description="Du betreust im aktiven Schuljahr noch kein Modul." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mods.map((mod) => {
            const c = counts.get(mod.id)!;
            const pct = Math.min(100, Math.round((c.assigned / Math.max(1, mod.max)) * 100));
            return (
              <Link key={mod.id} href={`/module/${mod.id}/teilnehmer`} className="group">
                <Card className="h-full p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-elevated">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold">{mod.title}</p>
                    <Badge tone={MODULE_STATUS_TONES[mod.status]}>{MODULE_STATUS_LABELS[mod.status]}</Badge>
                  </div>
                  <p className="mt-4 text-3xl font-semibold tabular">
                    {c.assigned}
                    <span className="text-base font-normal text-muted-foreground"> / {mod.max} Plätze</span>
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", c.assigned < mod.min ? "bg-warning" : "bg-success")} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
                    <span>
                      {c.waitlisted ? `${c.waitlisted} auf der Warteliste` : c.assigned < mod.min ? `Minimum ${mod.min} noch nicht erreicht` : `${Math.max(0, mod.max - c.assigned)} frei`}
                    </span>
                    <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
