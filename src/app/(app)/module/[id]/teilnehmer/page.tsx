import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, notInArray } from "drizzle-orm";
import { ArrowLeft, Download, Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { getManageableModule } from "@/lib/services/modules";
import { ACTIVE_STATUSES } from "@/lib/services/enrollments";
import { ENROLLMENT_STATUS_LABELS, ENROLLMENT_STATUS_TONES } from "@/lib/enrollments-ui";
import { cn, formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { EnrollmentStatusSelect, ParticipantAdmin } from "@/components/registration/participant-controls";

export const metadata: Metadata = { title: "Teilnehmer" };

const GROUPS = [
  { key: "ASSIGNED", title: "Zugeordnet" },
  { key: "REGISTERED", title: "Angemeldet, noch nicht zugeteilt" },
  { key: "WAITLISTED", title: "Warteliste" },
  { key: "OTHER", title: "Nicht zugeteilt / abgemeldet" },
] as const;

export default async function ParticipantsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("modules.createOwn");
  const { id } = await params;
  const mod = await getManageableModule(id, user);
  if (!mod) notFound();
  const isAdmin = user.role === "ADMIN";

  const db = getDb();
  const e = schema.enrollments;
  const rows = await db
    .select({
      id: e.id,
      status: e.status,
      registeredAt: e.registeredAt,
      waitlistPosition: e.waitlistPosition,
      studentId: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      className: schema.studentProfiles.className,
    })
    .from(e)
    .innerJoin(schema.users, eq(schema.users.id, e.studentId))
    .leftJoin(schema.studentProfiles, eq(schema.studentProfiles.userId, e.studentId))
    .where(eq(e.moduleId, id))
    .orderBy(asc(e.waitlistPosition), asc(schema.studentProfiles.className), asc(schema.users.lastName));

  const students = isAdmin
    ? await db
        .select({ id: schema.users.id, firstName: schema.users.firstName, lastName: schema.users.lastName, className: schema.studentProfiles.className })
        .from(schema.users)
        .leftJoin(schema.studentProfiles, eq(schema.studentProfiles.userId, schema.users.id))
        .where(
          and(
            eq(schema.users.role, "STUDENT"),
            eq(schema.users.status, "ACTIVE"),
            notInArray(schema.users.id, db.select({ id: e.studentId }).from(e).where(and(eq(e.moduleId, id), inArray(e.status, [...ACTIVE_STATUSES])))),
          ),
        )
        .orderBy(asc(schema.users.lastName))
    : [];

  const group = (key: (typeof GROUPS)[number]["key"]) =>
    rows.filter((r) => (key === "OTHER" ? r.status === "NOT_ASSIGNED" || r.status === "WITHDRAWN" : r.status === key));
  const assigned = group("ASSIGNED").length;
  const free = mod.maxParticipants - assigned;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={`/module/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {mod.title}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Teilnehmer</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mod.title} · Modul #{mod.number}
          </p>
          <a href={`/api/export/teilnehmer?modul=${id}&jahr=${mod.schoolYearId}`} className={buttonVariants({ variant: "secondary", size: "sm", className: "mt-3" })}>
            <Download /> CSV exportieren
          </a>
        </div>
        <div className="flex gap-6 text-sm tabular">
          <div>
            <p className="text-muted-foreground">Zugeordnet</p>
            <p className={cn("text-xl font-semibold", assigned > mod.maxParticipants && "text-danger")}>
              {assigned} / {mod.maxParticipants}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Freie Plätze</p>
            <p className="text-xl font-semibold">{Math.max(0, free)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Minimum</p>
            <p className={cn("text-xl font-semibold", assigned < mod.minParticipants && "text-warning")}>{mod.minParticipants}</p>
          </div>
        </div>
      </div>

      <div className={cn("grid items-start gap-6", isAdmin && "lg:grid-cols-[1fr_340px]")}>
        <div className="space-y-6">
          {rows.length === 0 ? (
            <Card>
              <EmptyState icon={Users} title="Noch keine Anmeldungen" description="Sobald sich Schüler anmelden oder zugeordnet werden, erscheinen sie hier." />
            </Card>
          ) : (
            GROUPS.map(({ key, title }) => {
              const list = group(key);
              if (list.length === 0) return null;
              return (
                <Card key={key}>
                  <CardHeader className="flex-row items-center justify-between space-y-0">
                    <CardTitle>{title}</CardTitle>
                    <span className="text-sm text-muted-foreground tabular">{list.length}</span>
                  </CardHeader>
                  <Table>
                    <THead>
                      <tr>
                        {key === "WAITLISTED" && <TH className="w-12">Pos.</TH>}
                        <TH>Name</TH>
                        <TH>Klasse</TH>
                        <TH className="max-sm:hidden">Angemeldet</TH>
                        <TH>Status</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {list.map((r, i) => (
                        <TR key={r.id}>
                          {key === "WAITLISTED" && <TD className="tabular text-muted-foreground">{i + 1}</TD>}
                          <TD className="font-medium">
                            {r.lastName}, {r.firstName}
                          </TD>
                          <TD className="text-muted-foreground">{r.className ?? "–"}</TD>
                          <TD className="text-muted-foreground max-sm:hidden">{formatDateTime(r.registeredAt)}</TD>
                          <TD>
                            {isAdmin ? (
                              <EnrollmentStatusSelect enrollmentId={r.id} status={r.status} />
                            ) : (
                              <Badge tone={ENROLLMENT_STATUS_TONES[r.status]}>{ENROLLMENT_STATUS_LABELS[r.status]}</Badge>
                            )}
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </Card>
              );
            })
          )}
        </div>
        {isAdmin && (
          <ParticipantAdmin
            moduleId={id}
            pending={group("REGISTERED").length + group("WAITLISTED").length}
            students={students.map((s) => ({ id: s.id, name: `${s.lastName}, ${s.firstName}`, className: s.className }))}
          />
        )}
      </div>
    </div>
  );
}
