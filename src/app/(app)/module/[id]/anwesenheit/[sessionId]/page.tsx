import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getRecordableSession, sessionRoster } from "@/lib/services/attendance";
import { formatDate, formatHours, formatTime, formatWeekday } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AttendanceForm } from "@/components/attendance/attendance-form";
import { Users } from "lucide-react";

export const metadata: Metadata = { title: "Anwesenheit erfassen" };

export default async function RecordAttendancePage({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const user = await requirePermission("attendance.recordOwn");
  const { id, sessionId } = await params;
  const found = await getRecordableSession(sessionId, user);
  if (!found || found.mod.id !== id) notFound();
  const { session, mod } = found;
  const roster = await sessionRoster(sessionId, mod.id);
  const notStarted = session.startsAt.getTime() > Date.now() + 15 * 60000;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/module/${id}/anwesenheit`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Anwesenheit {mod.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{mod.title}</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground tabular">
        {formatWeekday(session.startsAt)}, {formatDate(session.startsAt)} · {formatTime(session.startsAt)}–{formatTime(session.endsAt)} Uhr · {formatHours(session.durationMinutes)}
        {session.location || mod.location ? ` · ${session.location || mod.location}` : ""}
      </p>
      {session.cancelled && <Alert tone="warning" className="mb-4">Dieser Termin ist abgesagt. Es wird keine Anwesenheit erfasst.</Alert>}
      {notStarted && !session.cancelled && <Alert className="mb-4">Die Anwesenheit kann ab Beginn des Termins erfasst werden.</Alert>}
      {roster.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="Keine Teilnehmer" description="Diesem Modul sind noch keine Schüler zugeordnet." />
        </Card>
      ) : (
        <AttendanceForm
          sessionId={sessionId}
          disabled={session.cancelled || notStarted}
          roster={roster.map((r) => ({
            studentId: r.studentId,
            name: `${r.lastName}, ${r.firstName}`,
            className: r.className,
            status: r.status,
            enrolled: Boolean(r.enrolled),
          }))}
        />
      )}
    </div>
  );
}
