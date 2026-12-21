"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, Users } from "lucide-react";
import { ROLES, type Role } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { listName } from "@/lib/utils";

export type ListUser = {
  id: string;
  firstName: string;
  lastName: string;
  shortCode: string | null;
  email: string;
  role: Role;
  className: string | null;
  active: boolean;
  /** Kurzinfo: Stunden (Schüler) bzw. Module und Klassenvorstand (Lehrpersonen) */
  detail: string | null;
  /** Schüler ist in keinem Modul */
  warn: boolean;
};

/**
 * Personenliste mit Sofortsuche: Gefiltert wird direkt im Browser bei jeder Eingabe, ohne
 * Filtern-Knopf und ohne Neuladen. Suche und Rolle stehen trotzdem in der Adresse (?q=…&rolle=…),
 * damit Zurück aus einem Profil wieder die gleiche Liste zeigt.
 */
export function UsersList({ users }: { users: ListUser[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [role, setRole] = useState(() => {
    const r = params.get("rolle");
    return ROLES.includes(r as Role) ? (r as Role) : "";
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Tabelle erst im Browser zeichnen: Hunderte Zeilen auf dem Server zu rendern kostet mehr
  // Rechenzeit, als Cloudflare Workers im Gratis-Tarif pro Anfrage erlauben.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const writeUrl = (nextQ: string, nextRole: string) => {
    const search = new URLSearchParams(params);
    search.delete("angelegt");
    if (nextQ.trim()) search.set("q", nextQ.trim());
    else search.delete("q");
    if (nextRole) search.set("rolle", nextRole);
    else search.delete("rolle");
    const qs = search.toString();
    window.history.replaceState(window.history.state, "", `${pathname}${qs ? `?${qs}` : ""}`);
  };

  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => writeUrl(value, role), 300);
  };
  const onRole = (value: string) => {
    setRole(value as Role | "");
    clearTimeout(timer.current);
    writeUrl(q, value);
  };

  const visible = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return users.filter((u) => {
      if (role && u.role !== role) return false;
      if (!words.length) return true;
      const hay = `${u.firstName} ${u.lastName} ${u.shortCode ?? ""} ${u.email} ${u.className ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [users, q, role]);

  return (
    <>
      <div role="search" className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={q}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Name, Kürzel, E-Mail oder Klasse suchen"
            aria-label="Personen durchsuchen"
            className="pl-10"
          />
        </div>
        <Select aria-label="Rolle" value={role} onChange={(e) => onRole(e.target.value)} className="sm:max-w-[12rem]">
          <option value="">Alle Rollen</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </Select>
        <span className="text-sm text-muted-foreground sm:ml-auto" aria-live="polite">
          {visible.length === users.length ? `${users.length} Personen` : `${visible.length} von ${users.length} Personen`}
        </span>
      </div>
      <Card>
        {!ready ? (
          <p className="px-6 py-8 text-sm text-muted-foreground">Personen werden geladen …</p>
        ) : visible.length === 0 ? (
          <EmptyState icon={Users} title="Keine Benutzer gefunden" />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Rolle</TH>
                <TH className="hidden sm:table-cell">Klasse</TH>
                <TH className="hidden md:table-cell">Stunden bzw. Module</TH>
              </TR>
            </THead>
            <TBody>
              {visible.map((u) => (
                <TR key={u.id}>
                  <TD>
                    <Link href={`/benutzer/${u.id}`} className="flex items-center gap-3 hover:text-primary">
                      <Avatar user={u} />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {listName(u)}
                          {!u.active && (
                            <Badge className="ml-2 align-middle">deaktiviert</Badge>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
                      </span>
                    </Link>
                  </TD>
                  <TD>{ROLE_LABELS[u.role]}</TD>
                  <TD className="hidden sm:table-cell">{u.className ?? "–"}</TD>
                  <TD className={u.warn ? "hidden text-warning md:table-cell" : "hidden text-muted-foreground md:table-cell"}>{u.detail ?? "–"}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
