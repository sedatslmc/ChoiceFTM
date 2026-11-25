import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { CalendarClock, Compass, MapPin, Search, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { getOpenPhase } from "@/lib/services/enrollments";
import { listCatalog } from "@/lib/services/catalog";
import { CATEGORY_BADGE } from "@/lib/category-colors";
import { ENROLLMENT_STATUS_LABELS, ENROLLMENT_STATUS_TONES } from "@/lib/enrollments-ui";
import { MODULE_KIND_LABELS } from "@/lib/modules-ui";
import { SCHEDULE_LABELS } from "@/lib/services/schedule";
import { cn, formatDateTime, formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox, Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Module entdecken" };

type Search = { q?: string; kategorie?: string; art?: string; frei?: string };

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("modules.browse");
  const sp = await searchParams;
  const year = await getActiveSchoolYear();
  if (!year) {
    return (
      <>
        <PageHeader title="Module entdecken" />
        <Card>
          <EmptyState icon={Compass} title="Noch kein Angebot" description="Sobald das Schuljahr startet, findest du hier alle Module." />
        </Card>
      </>
    );
  }
  const [all, phase, categories] = await Promise.all([
    listCatalog(year.id, user.id),
    getOpenPhase(year.id),
    getDb().select().from(schema.moduleCategories).orderBy(asc(schema.moduleCategories.name)),
  ]);
  const q = sp.q?.trim().toLowerCase() ?? "";
  const modules = all.filter(
    (m) =>
      (!q || `${m.title} ${m.description} ${m.location} ${m.supervisors.join(" ")}`.toLowerCase().includes(q)) &&
      (!sp.kategorie || m.categoryId === sp.kategorie) &&
      (!sp.art || m.kind === sp.art) &&
      (!sp.frei || m.free > 0),
  );

  return (
    <>
      <PageHeader title="Module entdecken" description={`Alle Angebote im Schuljahr ${year.name}. Anmeldungen sind verbindlich.`} />
      {phase ? (
        <Alert tone="success" className="mb-4">
          Die Anmeldung ist offen bis {formatDateTime(phase.closesAt)} Uhr.
        </Alert>
      ) : (
        <Alert className="mb-4">Die Anmeldung ist derzeit geschlossen. Du kannst dir die Module schon ansehen.</Alert>
      )}
      <Card className="mb-4">
        <form className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={sp.q} placeholder="Was interessiert dich?" className="pl-9" aria-label="Suche" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
            <Select name="kategorie" defaultValue={sp.kategorie ?? ""} aria-label="Kategorie" className="sm:w-44">
              <option value="">Alle Kategorien</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select name="art" defaultValue={sp.art ?? ""} aria-label="Art" className="sm:w-48">
              <option value="">Alle Arten</option>
              {Object.entries(MODULE_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
            <Checkbox name="frei" label="Nur mit freien Plätzen" defaultChecked={Boolean(sp.frei)} />
            <Button type="submit" variant="secondary">
              Filtern
            </Button>
          </div>
        </form>
      </Card>

      {modules.length === 0 ? (
        <Card>
          <EmptyState icon={Compass} title="Keine passenden Module" description="Passe die Filter an." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((m) => (
            <Link key={m.id} href={`/schueler/module/${m.id}`} className="group">
              <Card className="flex h-full flex-col p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-elevated">
                <div className="flex flex-wrap items-center gap-1.5">
                  {m.categoryName && <span className={cn("rounded px-1.5 py-px text-xs font-medium", CATEGORY_BADGE[m.categoryColor ?? "slate"])}>{m.categoryName}</span>}
                  {m.kind !== "ELECTIVE" && <span className="text-xs text-muted-foreground">{MODULE_KIND_LABELS[m.kind]}</span>}
                  {m.myStatus && m.myStatus !== "WITHDRAWN" && (
                    <Badge tone={ENROLLMENT_STATUS_TONES[m.myStatus]} className="ml-auto">
                      {ENROLLMENT_STATUS_LABELS[m.myStatus]}
                    </Badge>
                  )}
                </div>
                <p className="mt-2 text-lg font-semibold leading-snug">{m.title}</p>
                <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.description}</p>
                <dl className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="size-4 shrink-0" />
                    {SCHEDULE_LABELS[m.scheduleType]} · {formatHours(m.totalMinutes)} ({m.sessionCount} Termine)
                  </div>
                  {m.location && (
                    <div className="flex items-center gap-2">
                      <MapPin className="size-4 shrink-0" /> {m.location}
                    </div>
                  )}
                </dl>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm">
                  <span className="flex items-center gap-1.5 tabular">
                    <Users className="size-4 text-muted-foreground" />
                    {m.free > 0 ? (
                      <span>
                        <span className="font-medium">{m.free}</span> von {m.max} frei
                      </span>
                    ) : (
                      <span className="font-medium text-danger">Ausgebucht</span>
                    )}
                  </span>
                  {m.status === "CLOSED" && <span className="text-xs text-muted-foreground">Anmeldung geschlossen</span>}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
