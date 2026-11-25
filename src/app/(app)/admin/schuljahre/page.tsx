import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronRight, Plus } from "lucide-react";
import { count, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { SCHOOL_YEAR_STATUS_LABELS, SCHOOL_YEAR_STATUS_TONES } from "@/lib/school-years-ui";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Schuljahre" };

export default async function SchoolYearsPage() {
  await requirePermission("schoolYears.manage");
  const db = getDb();
  const y = schema.schoolYears;
  const years = await db
    .select({
      id: y.id,
      name: y.name,
      startDate: y.startDate,
      endDate: y.endDate,
      status: y.status,
      defaultTargetHours: y.defaultTargetHours,
      modules: count(schema.modules.id),
    })
    .from(y)
    .leftJoin(schema.modules, eq(schema.modules.schoolYearId, y.id))
    .groupBy(y.id)
    .orderBy(desc(y.startDate));

  return (
    <>
      <PageHeader
        title="Schuljahre"
        description="Schuljahre anlegen, aktivieren und archivieren. Es ist immer höchstens ein Schuljahr aktiv."
        actions={
          <Link href="/admin/schuljahre/neu" className={buttonVariants()}>
            <Plus /> Neues Schuljahr
          </Link>
        }
      />
      {years.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarDays} title="Noch keine Schuljahre" description="Lege das erste Schuljahr an, um Module zu erfassen." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {years.map((year) => (
            <Link key={year.id} href={`/admin/schuljahre/${year.id}`} className="group">
              <Card className="h-full p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-elevated">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold tracking-tight">{year.name}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {formatDate(year.startDate)} – {formatDate(year.endDate)}
                    </p>
                  </div>
                  <Badge tone={SCHOOL_YEAR_STATUS_TONES[year.status]} dot={year.status === "ACTIVE"}>
                    {SCHOOL_YEAR_STATUS_LABELS[year.status]}
                  </Badge>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Stundenziel</dt>
                    <dd className="font-medium tabular">{year.defaultTargetHours} h</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Module</dt>
                    <dd className="font-medium tabular">{year.modules}</dd>
                  </div>
                </dl>
                <span className="mt-4 flex items-center gap-1 text-sm font-medium text-primary">
                  Bearbeiten <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
