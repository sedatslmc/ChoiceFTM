import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { STATUS_LABELS, STATUS_TONES } from "@/lib/users-ui";
import { formatDateTime } from "@/lib/utils";
import { auditActionLabel } from "@/lib/audit-labels";
import { updateUserAction } from "@/server/user-actions";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserForm } from "@/components/users/user-form";
import { AccountActions } from "@/components/users/account-actions";
import { HourTargetForm } from "@/components/users/hour-target-form";
import { getActiveSchoolYear } from "@/lib/services/hours";
import { setStudentHourTargetAction } from "@/server/school-year-actions";

export const metadata: Metadata = { title: "Benutzer bearbeiten" };

export default async function UserDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ angelegt?: string }>;
}) {
  const actor = await requirePermission("users.manage");
  const { id } = await params;
  const { angelegt } = await searchParams;

  const db = getDb();
  const { auditLogs: log } = schema;
  const [user, providers, history] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, id), with: { student: true, staff: true } }),
    db.select({ id: schema.providers.id, name: schema.providers.name }).from(schema.providers).orderBy(asc(schema.providers.name)),
    db.query.auditLogs.findMany({
      where: and(eq(log.entityType, "User"), eq(log.entityId, id), notInArray(log.action, ["auth.login", "auth.logout"])),
      orderBy: desc(log.createdAt),
      limit: 6,
      with: { actor: { columns: { firstName: true, lastName: true } } },
    }),
  ]);
  if (!user) notFound();
  const isSelf = user.id === actor.id;

  const year = user.role === "STUDENT" ? await getActiveSchoolYear() : undefined;
  const hourTarget = year
    ? await db.query.studentHourTargets.findFirst({
        where: and(eq(schema.studentHourTargets.studentId, user.id), eq(schema.studentHourTargets.schoolYearId, year.id)),
      })
    : undefined;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/benutzer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Alle Benutzer
      </Link>

      <div className="mb-6 flex items-center gap-4">
        <Avatar user={user} className="size-14 text-base" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {user.firstName} {user.lastName}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{ROLE_LABELS[user.role]}</span>
            <Badge tone={STATUS_TONES[user.status]} dot>
              {STATUS_LABELS[user.status]}
            </Badge>
          </div>
        </div>
      </div>

      {angelegt && (
        <Alert tone="success" className="mb-6">
          Benutzer wurde angelegt.
          {user.status === "INVITED" && " Eine Einladung zum Festlegen des Passworts wurde per E-Mail versendet."}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <UserForm
          action={updateUserAction.bind(null, user.id)}
          providers={providers}
          mode="edit"
          hasPassword={Boolean(user.passwordHash)}
          isSelf={isSelf}
          defaults={{
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            role: user.role,
            status: user.status,
            className: user.student?.className,
            isExternal: user.staff?.isExternal,
            providerId: user.staff?.providerId,
            phone: user.staff?.phone,
          }}
        />
        <div className="space-y-6">
          <AccountActions userId={user.id} status={user.status} isSelf={isSelf} />
          {year && (
            <HourTargetForm
              action={setStudentHourTargetAction.bind(null, user.id, year.id)}
              yearName={year.name}
              defaultHours={year.defaultTargetHours}
              current={hourTarget ?? null}
            />
          )}
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Angelegt</dt>
                  <dd>{formatDateTime(user.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Letzte Anmeldung</dt>
                  <dd>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Nie"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">E-Mail bestätigt</dt>
                  <dd>{user.emailVerifiedAt ? formatDateTime(user.emailVerifiedAt) : "Nein"}</dd>
                </div>
              </dl>
              {history.length > 0 && (
                <>
                  <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-muted-foreground">Verlauf</p>
                  <ul className="space-y-2 text-xs">
                    {history.map((h) => (
                      <li key={h.id} className="flex justify-between gap-3">
                        <span className="truncate">
                          {h.actor ? `${h.actor.firstName} ${h.actor.lastName}` : "System"} {auditActionLabel(h.action)}
                        </span>
                        <time className="shrink-0 text-muted-foreground">{formatDateTime(h.createdAt)}</time>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
