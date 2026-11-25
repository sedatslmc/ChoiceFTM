import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, count, eq, like, or, sql, type SQL } from "drizzle-orm";
import type { Role, UserStatus } from "@/db/schema";
import { ChevronLeft, ChevronRight, Plus, Search, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { STATUS_LABELS, STATUS_TONES } from "@/lib/users-ui";
import { cn, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Benutzer" };

const PAGE_SIZE = 25;
const ROLES = ["ADMIN", "TEACHER", "STUDENT"] as const;
const STATUSES = ["ACTIVE", "INVITED", "INACTIVE"] as const;

type Search = { q?: string; rolle?: string; status?: string; klasse?: string; seite?: string };

export default async function UsersPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requirePermission("users.read");
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const role = ROLES.find((r) => r === sp.rolle) as Role | undefined;
  const status = STATUSES.find((s) => s === sp.status) as UserStatus | undefined;
  const className = sp.klasse?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(sp.seite ?? "1", 10) || 1);

  const db = getDb();
  const { users: u, studentProfiles: sp_, staffProfiles: st, providers: pr } = schema;
  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const filters: (SQL | undefined)[] = [
    role && eq(u.role, role),
    status && eq(u.status, status),
    className ? eq(sp_.className, className) : undefined,
    q
      ? or(
          like(u.firstName, pattern),
          like(u.lastName, pattern),
          like(u.email, pattern),
          like(sql`${u.firstName} || ' ' || ${u.lastName}`, pattern),
        )
      : undefined,
  ];
  const where = and(...filters.filter(Boolean));

  const [users, [totalRow], roleCounts, classes] = await Promise.all([
    db
      .select({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        role: u.role,
        status: u.status,
        lastLoginAt: u.lastLoginAt,
        className: sp_.className,
        isStaff: sql<boolean>`${st.userId} is not null`,
        isExternal: st.isExternal,
        providerName: pr.name,
      })
      .from(u)
      .leftJoin(sp_, eq(sp_.userId, u.id))
      .leftJoin(st, eq(st.userId, u.id))
      .leftJoin(pr, eq(pr.id, st.providerId))
      .where(where)
      .orderBy(asc(u.lastName), asc(u.firstName))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(u).leftJoin(sp_, eq(sp_.userId, u.id)).where(where),
    db.select({ role: u.role, n: count() }).from(u).groupBy(u.role),
    db.selectDistinct({ className: sp_.className }).from(sp_).orderBy(asc(sp_.className)),
  ]);
  const total = totalRow?.n ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const countFor = (r: Role) => roleCounts.find((c) => c.role === r)?.n ?? 0;

  const qs = (overrides: Partial<Search>) => {
    const params = new URLSearchParams();
    const merged = { q, rolle: role, status, klasse: className, seite: String(page), ...overrides };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "seite" && v === "1")) params.set(k, v);
    const s = params.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      <PageHeader
        title="Benutzer"
        description="Schüler, Lehrpersonen, Betreuer und Administratoren verwalten."
        actions={
          <Link href="/admin/benutzer/neu" className={buttonVariants()}>
            <Plus /> Benutzer anlegen
          </Link>
        }
      />

      {/* Rollen-Tabs */}
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border bg-surface p-1 text-sm shadow-card sm:w-fit">
        {[{ key: undefined, label: "Alle", count: roleCounts.reduce((a, c) => a + c.n, 0) }, ...ROLES.map((r) => ({ key: r, label: ROLE_LABELS[r], count: countFor(r) }))].map((tab) => (
          <Link
            key={tab.label}
            href={`/admin/benutzer${qs({ rolle: tab.key, seite: "1", klasse: tab.key === "STUDENT" ? className : undefined })}`}
            className={cn(
              "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-1.5 font-medium transition-colors",
              role === tab.key ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            <span className="tabular text-xs opacity-70">{tab.count}</span>
          </Link>
        ))}
      </div>

      <Card>
        <form className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center" role="search">
          {role && <input type="hidden" name="rolle" value={role} />}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Name oder E-Mail suchen …" className="pl-9" aria-label="Suche" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            {(role === "STUDENT" || !role) && classes.length > 0 && (
              <Select name="klasse" defaultValue={className ?? ""} aria-label="Klasse" className="sm:w-36">
                <option value="">Alle Klassen</option>
                {classes.map((c) => (
                  <option key={c.className} value={c.className}>
                    {c.className}
                  </option>
                ))}
              </Select>
            )}
            <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="sm:w-40">
              <option value="">Alle Status</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary" className="col-span-2 sm:col-span-1">
              Filtern
            </Button>
          </div>
        </form>

        {users.length === 0 ? (
          <EmptyState icon={Users} title="Keine Benutzer gefunden" description="Passe die Filter an oder lege einen neuen Benutzer an." />
        ) : (
          <>
            {/* Tabelle ab Tablet */}
            <div className="hidden md:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Name</TH>
                    <TH>Rolle</TH>
                    <TH>Klasse / Anbieter</TH>
                    <TH>Status</TH>
                    <TH>Letzte Anmeldung</TH>
                  </tr>
                </THead>
                <TBody>
                  {users.map((u) => (
                    <TR key={u.id} className="relative">
                      <TD>
                        <Link href={`/admin/benutzer/${u.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                          <Avatar user={u} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {u.lastName}, {u.firstName}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                          </span>
                        </Link>
                      </TD>
                      <TD className="text-muted-foreground">{ROLE_LABELS[u.role]}</TD>
                      <TD className="text-muted-foreground">
                        {u.className ?? (u.isStaff ? (u.providerName ?? (u.isExternal ? "Extern" : "Schule")) : "–")}
                      </TD>
                      <TD>
                        <Badge tone={STATUS_TONES[u.status]} dot>
                          {STATUS_LABELS[u.status]}
                        </Badge>
                      </TD>
                      <TD className="text-muted-foreground">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Nie"}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            {/* Karten auf dem Smartphone */}
            <ul className="divide-y md:hidden">
              {users.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/benutzer/${u.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-muted">
                    <Avatar user={u} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {u.firstName} {u.lastName}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {ROLE_LABELS[u.role]}
                        {u.className ? ` · ${u.className}` : ""}
                      </span>
                    </span>
                    <Badge tone={STATUS_TONES[u.status]}>{STATUS_LABELS[u.status]}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex items-center justify-between border-t px-4 py-3 text-sm text-muted-foreground">
          <span className="tabular">
            {total === 0 ? "0" : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)}`} von {total}
          </span>
          <div className="flex gap-2">
            <Link
              aria-disabled={page <= 1}
              href={`/admin/benutzer${qs({ seite: String(page - 1) })}`}
              className={buttonVariants({ variant: "secondary", size: "sm", className: page <= 1 ? "pointer-events-none opacity-50" : "" })}
            >
              <ChevronLeft /> Zurück
            </Link>
            <Link
              aria-disabled={page >= pages}
              href={`/admin/benutzer${qs({ seite: String(page + 1) })}`}
              className={buttonVariants({ variant: "secondary", size: "sm", className: page >= pages ? "pointer-events-none opacity-50" : "" })}
            >
              Weiter <ChevronRight />
            </Link>
          </div>
        </div>
      </Card>
    </>
  );
}
