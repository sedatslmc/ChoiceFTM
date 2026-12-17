import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { Plus } from "lucide-react";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { classHeadList, getActiveYear, listModules, studentTotals } from "@/lib/data";
import { formatHours } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { UsersList } from "./users-list";
import { FirstNamesForm } from "./user-form";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Personen" };

// Alle Personen kommen auf einmal, gefiltert wird sofort im Browser (siehe UsersList).
const LIMIT = 5000;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ angelegt?: string }> }) {
  await requireUser("ADMIN");
  const { angelegt } = await searchParams;
  const users = await (await getDb())
    .select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      shortCode: schema.users.shortCode,
      email: schema.users.email,
      role: schema.users.role,
      className: schema.users.className,
      active: schema.users.active,
    })
    .from(schema.users)
    .orderBy(asc(schema.users.role), asc(schema.users.lastName), asc(schema.users.firstName))
    .limit(LIMIT);

  // Kurzinfo je Person: Schüler mit Stunden, Lehrpersonen mit Modulen und Klassenvorstand
  const year = await getActiveYear();
  const [totals, modules, heads] = year ? await Promise.all([studentTotals(year), listModules(year.id), classHeadList()]) : [[], [], new Map()];
  const hours = new Map(totals.map((t) => [t.id, t]));
  const teaching = new Map<string, number>();
  for (const m of modules) for (const t of [m.teacherId, m.coTeacherId]) if (t) teaching.set(t, (teaching.get(t) ?? 0) + 1);
  const headOf = new Map<string, string[]>();
  for (const [cls, h] of heads) headOf.set(h.teacherId, [...(headOf.get(h.teacherId) ?? []), cls]);
  const rows = users.map((u) => {
    const t = hours.get(u.id);
    const n = teaching.get(u.id) ?? 0;
    const kv = headOf.get(u.id);
    const detail =
      u.role === "STUDENT"
        ? t
          ? t.modules === 0
            ? "kein Modul"
            : `${formatHours(t.completedMinutes)} absolviert · ${formatHours(t.plannedMinutes)} gebucht`
          : null
        : [n ? `${n} ${n === 1 ? "Modul" : "Module"}` : null, kv ? `KV ${kv.join(", ")}` : null].filter(Boolean).join(" · ") || null;
    return { ...u, detail, warn: u.role === "STUDENT" && t?.modules === 0 };
  });

  // Lehrpersonen mit Kürzel, aber ohne Vornamen (z. B. aus der Lehrerliste der Schule übernommen)
  const missingFirstNames = users.filter((u) => u.role !== "STUDENT" && u.shortCode && !u.firstName.trim()).map((u) => u.shortCode!);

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
      {missingFirstNames.length > 0 && (
        <Card className="mb-4">
          <CardContent className="pt-5">
            <details>
              <summary className="cursor-pointer text-sm font-medium">
                Vornamen von Lehrpersonen eintragen ({missingFirstNames.length} ohne Vornamen)
              </summary>
              <div className="mt-4">
                <FirstNamesForm missing={missingFirstNames} />
              </div>
            </details>
          </CardContent>
        </Card>
      )}
      <UsersList users={rows} />
    </>
  );
}
