import type { Metadata } from "next";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { Plus } from "lucide-react";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { UsersList } from "./users-list";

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
      email: schema.users.email,
      role: schema.users.role,
      className: schema.users.className,
      active: schema.users.active,
    })
    .from(schema.users)
    .orderBy(asc(schema.users.role), asc(schema.users.lastName), asc(schema.users.firstName))
    .limit(LIMIT);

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
      <UsersList users={users} />
    </>
  );
}
