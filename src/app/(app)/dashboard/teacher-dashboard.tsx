import { BookOpen, ClipboardCheck, GraduationCap } from "lucide-react";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SessionUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export async function TeacherDashboard({ user }: { user: SessionUser }) {
  const db = getDb();
  const { moduleSupervisors: ms, modules: m, enrollments: e } = schema;
  const [[mods], [participants]] = await Promise.all([
    db
      .select({ n: db.$count(ms) })
      .from(ms)
      .innerJoin(m, eq(ms.moduleId, m.id))
      .where(and(eq(ms.userId, user.id), ne(m.status, "INACTIVE"))),
    db
      .select({ n: db.$count(e) })
      .from(e)
      .innerJoin(ms, eq(ms.moduleId, e.moduleId))
      .where(and(eq(ms.userId, user.id), eq(e.status, "ASSIGNED"))),
  ]);
  const modules = mods?.n ?? 0;

  return (
    <>
      <PageHeader title={`Hallo ${user.firstName}`} description="Deine Module, Teilnehmer und Anwesenheiten im Überblick." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard label="Meine Module" value={modules} icon={BookOpen} />
        <StatCard label="Teilnehmer gesamt" value={participants?.n ?? 0} icon={GraduationCap} />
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
