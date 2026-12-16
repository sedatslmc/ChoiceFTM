import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { getDb, schema } from "@/db";
import { canManageModule } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { getModule, moduleParticipants } from "@/lib/data";
import { utcToZoned } from "@/lib/time";
import { formatDayShort, formatTimeRange } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AttendanceForm } from "./attendance-form";
import { attendanceVisibleWhere, schoolToday } from "@/lib/clock";

export const metadata: Metadata = { title: "Anwesenheit" };

export default async function AttendancePage({ params }: { params: Promise<{ id: string; terminId: string }> }) {
  const user = await requireUser("ADMIN", "TEACHER");
  const { id, terminId } = await params;
  const mod = await getModule(id);
  const db = await getDb();
  const session = await db.query.sessions.findFirst({ where: eq(schema.sessions.id, terminId) });
  if (!mod || !session || session.moduleId !== mod.id || !canManageModule(user, mod)) notFound();

  const [participants, records] = await Promise.all([
    moduleParticipants(mod.id),
    db
      .select()
      .from(schema.attendances)
      .where(and(eq(schema.attendances.sessionId, session.id), await attendanceVisibleWhere())),
  ]);
  const byStudent = new Map(records.map((r) => [r.studentId, r.present]));
  const early = utcToZoned(session.startsAt).day > (await schoolToday());

  return (
    <>
      <Link href={`/module/${mod.id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {mod.title}
      </Link>
      <PageHeader
        title="Anwesenheit erfassen"
        description={`${formatDayShort(session.startsAt)}, ${formatTimeRange(session.startsAt, session.durationMinutes)} Uhr`}
      />
      <Card className="max-w-3xl">
        <CardContent className="pt-6 sm:pt-6">
          {early ? (
            <Alert tone="warning">Die Anwesenheit kann erst ab dem Tag des Termins erfasst werden.</Alert>
          ) : participants.length === 0 ? (
            <p className="text-sm text-muted-foreground">Für dieses Modul ist niemand angemeldet.</p>
          ) : (
            <AttendanceForm
              sessionId={session.id}
              returnTo={user.role === "TEACHER" ? "/dashboard" : `/module/${mod.id}`}
              rows={participants.map((p) => ({
                id: p.id,
                name: `${p.lastName}, ${p.firstName}`,
                className: p.className,
                present: byStudent.has(p.id) ? byStudent.get(p.id)! : null,
              }))}
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}
