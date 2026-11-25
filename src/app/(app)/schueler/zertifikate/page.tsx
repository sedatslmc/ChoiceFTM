import type { Metadata } from "next";
import { Award, FileDown } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { studentCompletions } from "@/lib/services/completions";
import { pickSchoolYear } from "@/lib/services/years";
import { COMPLETION_LABELS, COMPLETION_TONES } from "@/lib/completion-ui";
import type { CompletionStatus } from "@/lib/completion-rules";
import { MODULE_KIND_LABELS } from "@/lib/modules-ui";
import { formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Teilnahme & Zertifikate" };

export default async function MyCertificatesPage() {
  const user = await requirePermission("certificates.readOwn");
  const { years } = await pickSchoolYear();
  const rows = await studentCompletions(user.id, years.map((y) => y.id));
  const byYear = new Map<string, typeof rows>();
  for (const r of rows) byYear.set(r.yearName, [...(byYear.get(r.yearName) ?? []), r]);

  return (
    <>
      <PageHeader title="Teilnahme & Zertifikate" description="Deine abgeschlossenen Module. Für erfolgreich besuchte Module kannst du das Zertifikat als PDF öffnen und drucken." />
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={Award} title="Noch keine Abschlüsse" description="Sobald deine Lehrperson den Abschluss eines Moduls festhält, erscheint er hier." />
        </Card>
      ) : (
        <div className="space-y-6">
          {[...byYear.entries()].reverse().map(([yearName, list]) => (
            <section key={yearName}>
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">Schuljahr {yearName}</h2>
              <Card>
                <ul className="divide-y">
                  {list.map((r) => (
                    <li key={r.moduleId} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{r.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {MODULE_KIND_LABELS[r.kind]}
                          {r.completedAt ? ` · abgeschlossen am ${formatDate(r.completedAt)}` : ""}
                        </span>
                      </span>
                      <Badge tone={COMPLETION_TONES[r.status as CompletionStatus]}>{COMPLETION_LABELS[r.status as CompletionStatus]}</Badge>
                      {r.certificateId && (
                        <a href={`/api/zertifikate/${r.certificateId}`} target="_blank" rel="noopener" className={buttonVariants({ size: "sm" })}>
                          <FileDown /> Zertifikat
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
