import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Download, Eye, FileCheck2, FileText, type LucideIcon } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { studentDocuments, type DocumentKind } from "@/lib/documents";
import { formatHours } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Zertifikate & Kurzbestätigung" };

const KINDS: Record<DocumentKind, { label: string; icon: LucideIcon; tone: "success" | "primary" | "neutral" }> = {
  certificate: { label: "Zertifikat", icon: Award, tone: "success" },
  module: { label: "Kurzbestätigung", icon: FileCheck2, tone: "primary" },
  year: { label: "Kurzbestätigung", icon: FileText, tone: "neutral" },
};

/** Schüler: alle Zertifikate und Kurzbestätigungen als PDF, nach Schuljahr. */
export default async function CertificatesPage() {
  const user = await requireUser();
  if (user.role !== "STUDENT") redirect("/dashboard");
  const years = await studentDocuments(user.id);
  const certificates = years.reduce((n, y) => n + y.documents.filter((d) => d.kind === "certificate").length, 0);

  return (
    <>
      <PageHeader
        title="Zertifikate & Kurzbestätigung"
        description="Deine Nachweise als PDF. Sie werden beim Öffnen aus deiner erfassten Anwesenheit erstellt und sind daher immer aktuell."
      />
      <Alert tone="info" className="mb-6">
        <strong>Zertifikat</strong> gibt es für jedes abgeschlossene Modul mit mindestens 80 % Anwesenheit.{" "}
        <strong>Kurzbestätigungen</strong> bestätigen deine besuchten Stunden, auch während ein Modul noch läuft.
      </Alert>

      {years.length === 0 ? (
        <Card>
          <EmptyState
            icon={Award}
            title="Noch keine Nachweise"
            description="Sobald du ein Modul besuchst und deine Anwesenheit erfasst ist, erscheinen hier deine Bestätigungen."
            action={
              <Link href="/module" className={buttonVariants()}>
                Module wählen
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {years.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {certificates === 1 ? "1 Zertifikat" : `${certificates} Zertifikate`} in {years.length === 1 ? "einem Schuljahr" : `${years.length} Schuljahren`}
            </p>
          )}
          {years.map(({ year, completedMinutes, documents, missed }) => (
            <Card key={year.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Schuljahr {year.name}</CardTitle>
                  {year.active && <Badge tone="primary">aktuell</Badge>}
                </div>
                <CardDescription>
                  {formatHours(completedMinutes)} von {year.targetHours} h besucht
                </CardDescription>
              </CardHeader>
              {documents.length === 0 ? (
                <p className="border-t px-5 py-4 text-sm text-muted-foreground sm:px-6">In diesem Schuljahr wurde noch keine Anwesenheit erfasst.</p>
              ) : (
                <ul className="divide-y border-t">
                  {documents.map((d) => {
                    const kind = KINDS[d.kind];
                    const Icon = kind.icon;
                    return (
                      <li key={d.href} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:flex-nowrap sm:px-6">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-foreground/[0.06] text-primary">
                          <Icon className="size-5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium">{d.title}</span>
                            <Badge tone={kind.tone}>{kind.label}</Badge>
                          </span>
                          <span className="block text-xs text-muted-foreground">PDF · {d.detail}</span>
                        </span>
                        <span className="flex w-full gap-2 sm:w-auto">
                          <a
                            href={`${d.href}${d.href.includes("?") ? "&" : "?"}ansicht=1`}
                            target="_blank"
                            rel="noopener"
                            className={buttonVariants({ size: "sm", variant: "secondary", className: "flex-1 sm:flex-none" })}
                            aria-label={`${d.title} ansehen`}
                          >
                            <Eye /> Ansehen
                          </a>
                          <a
                            href={d.href}
                            download
                            className={buttonVariants({ size: "sm", variant: "secondary", className: "flex-1 sm:flex-none" })}
                            aria-label={`${d.title} herunterladen`}
                          >
                            <Download /> PDF
                          </a>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {missed.length > 0 && (
                <p className="border-t px-5 py-3 text-xs text-muted-foreground sm:px-6">
                  Kein Zertifikat (Anwesenheit unter 80 %): {missed.map((m) => `${m.title} (${m.quota ?? 0} %)`).join(", ")}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
