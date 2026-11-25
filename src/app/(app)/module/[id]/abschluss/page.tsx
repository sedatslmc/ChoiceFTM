import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, FileDown, GraduationCap } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { getManageableModule } from "@/lib/services/modules";
import { moduleCompletionRows } from "@/lib/services/completions";
import { COMPLETION_LABELS, COMPLETION_SHORT, COMPLETION_TONES } from "@/lib/completion-ui";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ApplySuggestions, CompletionSelect } from "@/components/completion/completion-controls";

export const metadata: Metadata = { title: "Abschluss" };

export default async function CompletionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("attendance.recordOwn");
  const { id } = await params;
  const mod = await getManageableModule(id, user);
  if (!mod) notFound();
  const rows = await moduleCompletionRows(id, mod.successMinAttendance);
  const open = rows.filter((r) => !r.confirmed && r.suggestion !== "OPEN").length;
  const passed = rows.filter((r) => r.status === "PASSED").length;
  const total = rows[0]?.sessionsTotal ?? 0;

  return (
    <div className="mx-auto max-w-5xl">
      <Link href={`/module/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {mod.title}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Abschluss und Zertifikate</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Erfolgskriterium: mindestens {mod.successMinAttendance} % Anwesenheit. Ein Vorschlag entsteht, sobald alle {total} Termine erfasst sind. Für „Erfolgreich“
        wird automatisch ein Zertifikat ausgestellt.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
        <p className="text-sm text-muted-foreground tabular">
          {rows.length} Teilnehmer · {passed} erfolgreich · {rows.filter((r) => r.status === "FAILED").length} nicht erfolgreich ·{" "}
          {rows.filter((r) => r.status === "OPEN").length} offen
        </p>
        <ApplySuggestions moduleId={id} count={open} />
      </div>

      <Card className="mt-4">
        {rows.length === 0 ? (
          <EmptyState icon={GraduationCap} title="Noch keine Teilnehmer" description="Sobald Schüler zugeordnet sind, kannst du hier den Abschluss festhalten." />
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <THead>
                  <tr>
                    <TH>Schüler</TH>
                    <TH className="text-right">Quote</TH>
                    <TH className="text-right">Erfasst</TH>
                    <TH>Vorschlag</TH>
                    <TH>Abschluss</TH>
                    <TH>Zertifikat</TH>
                  </tr>
                </THead>
                <TBody>
                  {rows.map((r) => (
                    <TR key={r.id}>
                      <TD>
                        <span className="font-medium">
                          {r.lastName}, {r.firstName}
                        </span>
                        <span className="block text-xs text-muted-foreground">{r.className ?? "–"}</span>
                      </TD>
                      <TD className="tabular text-right">{r.quota === null ? "–" : `${r.quota} %`}</TD>
                      <TD className="tabular text-right text-muted-foreground">
                        {r.sessionsRecorded} / {r.sessionsTotal}
                      </TD>
                      <TD>
                        <Badge tone={COMPLETION_TONES[r.suggestion]}>{COMPLETION_SHORT[r.suggestion]}</Badge>
                      </TD>
                      <TD>
                        <CompletionSelect moduleId={id} studentId={r.id} status={r.status} name={`${r.firstName} ${r.lastName}`} />
                      </TD>
                      <TD>
                        {r.certificate ? (
                          <a href={`/api/zertifikate/${r.certificate.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                            <FileDown /> PDF
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">–</span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
            <ul className="divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id} className="space-y-2 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">
                      {r.firstName} {r.lastName}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular">
                      {r.quota === null ? "–" : `${r.quota} %`} · {r.sessionsRecorded}/{r.sessionsTotal}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">Vorschlag: {COMPLETION_LABELS[r.suggestion]}</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <CompletionSelect moduleId={id} studentId={r.id} status={r.status} name={`${r.firstName} ${r.lastName}`} />
                    </div>
                    {r.certificate && (
                      <a href={`/api/zertifikate/${r.certificate.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "secondary", size: "sm" })} aria-label="Zertifikat öffnen">
                        <Award />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Hinweis</CardTitle>
          <CardDescription>Schulnoten gibt es keine. Bewertet wird nur, ob das Modul erfolgreich besucht wurde.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Du kannst den Abschluss jederzeit ändern, auch abweichend vom Vorschlag. Wird „Erfolgreich“ zurückgenommen, wird das Zertifikat ungültig und verschwindet aus den Listen.
        </CardContent>
      </Card>
    </div>
  );
}
