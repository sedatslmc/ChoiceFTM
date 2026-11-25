import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { CalendarDays, MapPin } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { addDays, todayInSchool, utcToZoned, zonedToUtc } from "@/lib/time";
import { cn, formatHours, formatTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Termine" };

const RANGES = { "2": 14, "4": 28, "8": 56, "16": 112 } as const;

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ wochen?: string; vergangen?: string }> }) {
  const user = await requirePermission("modules.createOwn");
  const sp = await searchParams;
  const weeks = (sp.wochen && sp.wochen in RANGES ? sp.wochen : "4") as keyof typeof RANGES;
  const pastMode = sp.vergangen === "1";
  const today = todayInSchool();
  const fromDay = pastMode ? addDays(today, -RANGES[weeks]) : today;
  const toDay = pastMode ? today : addDays(today, RANGES[weeks]);

  const db = getDb();
  const s = schema.moduleSessions;
  const m = schema.modules;
  const own = db.select({ id: schema.moduleSupervisors.moduleId }).from(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.userId, user.id));
  // Lehrpersonen sehen nur Termine ihrer eigenen Module, Administratoren alle.
  const rows = await db
    .select({
      id: s.id,
      startsAt: s.startsAt,
      durationMinutes: s.durationMinutes,
      sessionLocation: s.location,
      cancelled: s.cancelled,
      moduleId: m.id,
      title: m.title,
      number: m.number,
      location: m.location,
      status: m.status,
    })
    .from(s)
    .innerJoin(m, eq(m.id, s.moduleId))
    .where(and(gte(s.startsAt, zonedToUtc(fromDay, "00:00")), lt(s.startsAt, zonedToUtc(toDay, "23:59")), user.role === "ADMIN" ? undefined : inArray(m.id, own)))
    .orderBy(pastMode ? desc(s.startsAt) : asc(s.startsAt))
    .limit(400);

  const list = rows;
  const groups = new Map<string, typeof rows>();
  for (const r of list) {
    const day = utcToZoned(r.startsAt).day;
    groups.set(day, [...(groups.get(day) ?? []), r]);
  }
  const dayLabel = (day: string) => {
    const label = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
    if (day === today) return `Heute · ${label}`;
    if (day === addDays(today, 1)) return `Morgen · ${label}`;
    return label;
  };
  const activeMinutes = rows.filter((r) => !r.cancelled).reduce((a, r) => a + r.durationMinutes, 0);
  const tab = (active: boolean) =>
    cn("whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors", active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground");

  return (
    <>
      <PageHeader
        title="Termine"
        description={user.role === "ADMIN" ? "Alle Termine aller Module." : "Deine Termine aus allen Modulen, die du betreust."}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <div className="flex gap-1 rounded-lg border bg-surface p-1 shadow-card">
          <Link href={`/termine?wochen=${weeks}`} className={tab(!pastMode)}>
            Kommende
          </Link>
          <Link href={`/termine?wochen=${weeks}&vergangen=1`} className={tab(pastMode)}>
            Vergangene
          </Link>
        </div>
        <div className="flex gap-1 rounded-lg border bg-surface p-1 shadow-card">
          {Object.keys(RANGES).map((w) => (
            <Link key={w} href={`/termine?wochen=${w}${pastMode ? "&vergangen=1" : ""}`} className={tab(w === weeks)}>
              {w} Wochen
            </Link>
          ))}
        </div>
        <span className="ml-auto text-muted-foreground tabular">
          {rows.length} Termine · {formatHours(activeMinutes)}
        </span>
      </div>

      {groups.size === 0 ? (
        <Card>
          <EmptyState icon={CalendarDays} title="Keine Termine im Zeitraum" description="Termine entstehen beim Anlegen eines Moduls oder werden im Modul einzeln hinzugefügt." />
        </Card>
      ) : (
        <div className="space-y-5">
          {[...groups.entries()].map(([day, items]) => (
            <section key={day}>
              <h2 className={cn("mb-2 text-sm font-semibold", day === today ? "text-primary" : "text-muted-foreground")}>{dayLabel(day)}</h2>
              <Card className="divide-y overflow-hidden">
                {items.map((r) => (
                  <Link key={r.id} href={`/module/${r.moduleId}`} className={cn("flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/50", r.cancelled && "opacity-60")}>
                    <div className="w-24 shrink-0 text-sm tabular">
                      <span className="block font-medium">{formatTime(r.startsAt)}</span>
                      <span className="block text-xs text-muted-foreground">bis {formatTime(new Date(r.startsAt.getTime() + r.durationMinutes * 60000))}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate font-medium", r.cancelled && "line-through")}>{r.title}</p>
                      <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <MapPin className="size-3 shrink-0" />
                        {r.sessionLocation || r.location || "Ort offen"} · #{r.number}
                      </p>
                    </div>
                    {r.cancelled ? <Badge tone="danger">Abgesagt</Badge> : r.status === "DRAFT" ? <Badge tone="warning">Entwurf</Badge> : null}
                  </Link>
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
