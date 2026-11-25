import { BookOpen, ClipboardCheck, GraduationCap } from "lucide-react";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export async function TeacherDashboard({ user }: { user: SessionUser }) {
  const [modules, participants] = await Promise.all([
    db.moduleSupervisor.count({ where: { userId: user.id, module: { status: { not: "INACTIVE" } } } }),
    db.enrollment.count({
      where: { status: "ASSIGNED", module: { supervisors: { some: { userId: user.id } } } },
    }),
  ]);

  return (
    <>
      <PageHeader title={`Hallo ${user.firstName}`} description="Deine Module, Teilnehmer und Anwesenheiten im Überblick." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="Meine Module" value={modules} icon={BookOpen} />
        <StatCard label="Teilnehmer gesamt" value={participants} icon={GraduationCap} />
        <StatCard label="Offene Anwesenheitslisten" value={0} icon={ClipboardCheck} hint="Ab Phase 4" />
      </div>
      <Card className="mt-6">
        <EmptyState
          icon={BookOpen}
          title="Noch keine Module"
          description="Sobald die Modulverwaltung (Phase 2) verfügbar ist, kannst du hier eigene Module anlegen und verwalten."
        />
      </Card>
    </>
  );
}
