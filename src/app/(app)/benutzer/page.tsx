import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, like, or, type SQL } from "drizzle-orm";
import { Plus, Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { ROLES, type Role } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Personen" };

const LIMIT = 500;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ rolle?: string; q?: string; angelegt?: string }> }) {
  await requireUser("ADMIN");
  const { rolle, q, angelegt } = await searchParams;
  const role = ROLES.includes(rolle as Role) ? (rolle as Role) : undefined;
  const conditions: SQL[] = [];
  if (role) conditions.push(eq(schema.users.role, role));
  if (q?.trim()) {
    const term = `%${q.trim()}%`;
    conditions.push(or(like(schema.users.firstName, term), like(schema.users.lastName, term), like(schema.users.email, term), like(schema.users.className, term))!);
  }
  const users = await (await getDb())
    .select()
    .from(schema.users)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(schema.users.role), asc(schema.users.lastName), asc(schema.users.firstName))
    .limit(LIMIT + 1);
  const more = users.length > LIMIT;
  if (more) users.length = LIMIT;

  return (
    <>
      <PageHeader
        title="Personen"
        description="Schüler, Lehrpersonen und Administratoren."
        actions={
          <Link href="/benutzer/neu" className={buttonVariants()}>
            <Plus /> Person anlegen
          </Link>
        }
      />
      {angelegt && (
        <Alert tone="success" className="mb-4">
          Benutzer angelegt.
        </Alert>
      )}
      <form className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input name="q" defaultValue={q} placeholder="Name, E-Mail oder Klasse suchen" className="sm:max-w-xs" />
        <Select name="rolle" defaultValue={role ?? ""} className="sm:max-w-[12rem]">
          <option value="">Alle Rollen</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        <button className={buttonVariants({ variant: "secondary" })}>Filtern</button>
      </form>
      {more && (
        <Alert tone="info" className="mb-4">
          Es werden die ersten {LIMIT} Personen angezeigt. Bitte über Suche oder Rolle eingrenzen.
        </Alert>
      )}
      <Card>
        {users.length === 0 ? (
          <EmptyState icon={Users} title="Keine Benutzer gefunden" />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Rolle</TH>
                <TH className="hidden sm:table-cell">Klasse</TH>
                <TH>Status</TH>
              </TR>
            </THead>
            <TBody>
              {users.map((u) => (
                <TR key={u.id}>
                  <TD>
                    <Link href={`/benutzer/${u.id}`} className="flex items-center gap-3 hover:text-primary">
                      <Avatar user={u} />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {u.lastName}, {u.firstName}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                      </span>
                    </Link>
                  </TD>
                  <TD>{ROLE_LABELS[u.role]}</TD>
                  <TD className="hidden sm:table-cell">{u.className ?? "–"}</TD>
                  <TD>{u.active ? <Badge tone="success">aktiv</Badge> : <Badge>deaktiviert</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
