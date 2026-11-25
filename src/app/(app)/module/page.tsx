import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray, like, ne, or, sql, type SQL } from "drizzle-orm";
import { BookOpen, Download, Plus, Search } from "lucide-react";
import { col } from "@/db/sql";
import { getDb, schema } from "@/db";
import type { ModuleStatus } from "@/db/schema";
import { requirePermission } from "@/lib/auth/session";
import { MODULE_KIND_LABELS, MODULE_STATUS_LABELS, MODULE_STATUS_TONES } from "@/lib/modules-ui";
import { SCHEDULE_LABELS } from "@/lib/services/schedule";
import { CATEGORY_BADGE } from "@/lib/category-colors";
import { cn, formatDate, formatHours } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Input, Select } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Module" };

const STATUSES = ["DRAFT", "OPEN", "CLOSED", "INACTIVE"] as const;
type Search = { q?: string; jahr?: string; kategorie?: string; status?: string; geloescht?: string };

export default async function ModulesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("modules.createOwn");
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const status = STATUSES.find((s) => s === sp.status) as ModuleStatus | undefined;

  const db = getDb();
  const m = schema.modules;
  const [years, categories] = await Promise.all([
    db.select({ id: schema.schoolYears.id, name: schema.schoolYears.name, status: schema.schoolYears.status }).from(schema.schoolYears).orderBy(desc(schema.schoolYears.startDate)),
    db.select().from(schema.moduleCategories).orderBy(asc(schema.moduleCategories.name)),
  ]);
  // Standard: aktives Schuljahr, sonst das neueste nicht archivierte.
  const defaultYear = years.find((y) => y.status === "ACTIVE") ?? years.find((y) => y.status !== "ARCHIVED") ?? years[0];
  const yearId = sp.jahr === "alle" ? undefined : (years.find((y) => y.id === sp.jahr) ?? defaultYear)?.id;
  const categoryId = categories.find((c) => c.id === sp.kategorie)?.id;
  const pattern = `%${q.replace(/[%_]/g, "")}%`;

  const filters: (SQL | undefined)[] = [
    yearId ? eq(m.schoolYearId, yearId) : undefined,
    categoryId ? eq(m.categoryId, categoryId) : undefined,
    status ? eq(m.status, status) : isAdmin ? undefined : ne(m.status, "INACTIVE"),
    q ? or(like(m.title, pattern), like(m.location, pattern), sql`cast(${m.number} as text) = ${q.replace(/^#/, "")}`) : undefined,
    isAdmin
      ? undefined
      : inArray(m.id, db.select({ id: schema.moduleSupervisors.moduleId }).from(schema.moduleSupervisors).where(eq(schema.moduleSupervisors.userId, user.id))),
  ];

  const s = schema.moduleSessions;
  const rows = await db
    .select({
      id: m.id,
      number: m.number,
      title: m.title,
      kind: m.kind,
      status: m.status,
      scheduleType: m.scheduleType,
      startDate: m.startDate,
      endDate: m.endDate,
      totalMinutes: m.totalMinutes,
      minParticipants: m.minParticipants,
      maxParticipants: m.maxParticipants,
      location: m.location,
      categoryName: schema.moduleCategories.name,
      categoryColor: schema.moduleCategories.color,
      sessionCount: sql<number>`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)} and ${s.cancelled} = 0)`,
    })
    .from(m)
    .leftJoin(schema.moduleCategories, eq(schema.moduleCategories.id, m.categoryId))
    .where(and(...filters.filter(Boolean)))
    .orderBy(asc(m.title))
    .limit(500);

  const supervisors = rows.length
    ? await db
        .select({ moduleId: schema.moduleSupervisors.moduleId, isLead: schema.moduleSupervisors.isLead, firstName: schema.users.firstName, lastName: schema.users.lastName })
        .from(schema.moduleSupervisors)
        .innerJoin(schema.users, eq(schema.users.id, schema.moduleSupervisors.userId))
        .where(inArray(schema.moduleSupervisors.moduleId, rows.map((r) => r.id)))
    : [];
  const supervisorText = (id: string) =>
    supervisors
      .filter((x) => x.moduleId === id)
      .sort((a, b) => Number(b.isLead) - Number(a.isLead))
      .map((x) => `${x.firstName.charAt(0)}. ${x.lastName}`)
      .join(", ") || "–";

  const hasYears = years.length > 0;

  return (
    <>
      <PageHeader
        title={isAdmin ? "Module" : "Meine Module"}
        description={
          isAdmin
            ? "Alle Wahlmodule, Förderangebote und weiteren Angebote des Schuljahres."
            : "Module, die du betreust. Neue Module werden als Entwurf angelegt und von der Administration freigegeben."
        }
        actions={
          hasYears && (
            <>
              {yearId && (
                <a
                  href={`/api/export/module?${new URLSearchParams(Object.entries({ jahr: yearId, kategorie: categoryId, status }).filter(([, v]) => v) as [string, string][])}`}
                  className={buttonVariants({ variant: "secondary" })}
                >
                  <Download /> CSV
                </a>
              )}
              <Link href="/module/neu" className={buttonVariants()}>
                <Plus /> Neues Modul
              </Link>
            </>
          )
        }
      />
      {sp.geloescht && (
        <Alert tone="success" className="mb-4">
          Das Modul wurde gelöscht.
        </Alert>
      )}
      {!hasYears && (
        <Alert tone="warning" className="mb-4">
          Es gibt noch kein Schuljahr. {isAdmin ? <Link href="/admin/schuljahre/neu" className="font-medium underline">Jetzt anlegen</Link> : "Bitte wende dich an die Administration."}
        </Alert>
      )}

      <Card>
        <form className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Titel, Ort oder Modul-Nr. suchen …" className="pl-9" aria-label="Suche" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <Select name="jahr" defaultValue={yearId ?? "alle"} aria-label="Schuljahr" className="lg:w-36">
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
              <option value="alle">Alle Jahre</option>
            </Select>
            <Select name="kategorie" defaultValue={categoryId ?? ""} aria-label="Kategorie" className="lg:w-40">
              <option value="">Alle Kategorien</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="lg:w-48">
              <option value="">Alle Status</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {MODULE_STATUS_LABELS[st]}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">
              Filtern
            </Button>
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Keine Module gefunden"
            description={q || categoryId || status ? "Passe die Filter an." : isAdmin ? "Lege das erste Modul für dieses Schuljahr an." : "Du betreust in diesem Schuljahr noch kein Modul."}
          />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <THead>
                  <tr>
                    <TH className="w-16">Nr.</TH>
                    <TH>Modul</TH>
                    <TH>Zeitraum</TH>
                    <TH className="text-right">Umfang</TH>
                    <TH>Betreuung</TH>
                    <TH className="text-right">Plätze</TH>
                    <TH>Status</TH>
                  </tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id} className="relative">
                      <TD className="tabular text-muted-foreground">#{r.number}</TD>
                      <TD>
                        <Link href={`/module/${r.id}`} className="block min-w-0 after:absolute after:inset-0">
                          <span className="block truncate font-medium">{r.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            {r.categoryName && <span className={cn("rounded px-1.5 py-px font-medium", CATEGORY_BADGE[r.categoryColor ?? "slate"])}>{r.categoryName}</span>}
                            {r.kind !== "ELECTIVE" && <span>{MODULE_KIND_LABELS[r.kind]}</span>}
                            {r.location && <span className="truncate">· {r.location}</span>}
                          </span>
                        </Link>
                      </TD>
                      <TD className="text-muted-foreground">
                        <span className="block">{SCHEDULE_LABELS[r.scheduleType]}</span>
                        <span className="block text-xs">
                          {formatDate(r.startDate)}
                          {r.endDate && r.endDate !== r.startDate ? ` – ${formatDate(r.endDate)}` : ""}
                        </span>
                      </TD>
                      <TD className="text-right tabular">
                        <span className="block font-medium">{formatHours(r.totalMinutes)}</span>
                        <span className="block text-xs text-muted-foreground">{r.sessionCount} Termine</span>
                      </TD>
                      <TD className="max-w-48 truncate text-muted-foreground">{supervisorText(r.id)}</TD>
                      <TD className="text-right tabular text-muted-foreground">
                        {r.minParticipants}–{r.maxParticipants}
                      </TD>
                      <TD>
                        <Badge tone={MODULE_STATUS_TONES[r.status]} dot={r.status === "OPEN"}>
                          {MODULE_STATUS_LABELS[r.status]}
                        </Badge>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/module/${r.id}`} className="block px-4 py-3 active:bg-muted">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{r.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          #{r.number} · {SCHEDULE_LABELS[r.scheduleType]} · {formatHours(r.totalMinutes)}
                        </span>
                      </span>
                      <Badge tone={MODULE_STATUS_TONES[r.status]}>{MODULE_STATUS_LABELS[r.status]}</Badge>
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">{supervisorText(r.id)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="border-t px-4 py-3 text-sm text-muted-foreground tabular">
          {rows.length} {rows.length === 1 ? "Modul" : "Module"} · {formatHours(rows.reduce((a, r) => a + r.totalMinutes, 0))} geplant
        </div>
      </Card>
    </>
  );
}
