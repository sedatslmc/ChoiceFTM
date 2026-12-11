import "server-only";

import type { SchoolYear } from "@/db/schema";
import { enrollmentStats, getYears, type EnrollmentStats } from "./data";
import { formatDate, formatHours } from "./utils";

/**
 * Nachweise eines Schülers (Reiter „Zertifikate & Kurzbestätigung“). Alle PDFs werden bei jedem
 * Abruf aus den erfassten Anwesenheiten erzeugt, daher passen sie immer zu den besuchten Modulen:
 *
 *   Zertifikat            Modul abgeschlossen und Anwesenheit ≥ 80 %  → /api/zertifikat/<modul>
 *   Teilnahmebestätigung  Modul mit mindestens einer besuchten Stunde → /api/bestaetigung?modul=<modul>
 *   Stundenbestätigung    Schuljahr mit mindestens einer besuchten Stunde → /api/bestaetigung?jahr=<jahr>
 */
export type DocumentKind = "certificate" | "module" | "year";

export type StudentDocument = {
  kind: DocumentKind;
  title: string;
  detail: string;
  href: string;
};

export type YearDocuments = {
  year: SchoolYear;
  completedMinutes: number;
  documents: StudentDocument[];
  /** Abgeschlossene Module ohne Zertifikat (Anwesenheit unter 80 %) */
  missed: EnrollmentStats[];
};

export function documentsForYear(year: SchoolYear, stats: EnrollmentStats[]): YearDocuments {
  const completedMinutes = stats.reduce((s, r) => s + r.presentMinutes, 0);
  const documents: StudentDocument[] = [];
  for (const s of stats.filter((r) => r.successful))
    documents.push({
      kind: "certificate",
      title: `Zertifikat: ${s.title}`,
      detail: `${formatDate(s.startDate)} – ${formatDate(s.endDate)} · ${formatHours(s.presentMinutes)} · Anwesenheit ${s.quota} %`,
      href: `/api/zertifikat/${s.moduleId}`,
    });
  for (const s of stats.filter((r) => r.presentMinutes > 0))
    documents.push({
      kind: "module",
      title: `Teilnahmebestätigung: ${s.title}`,
      detail: `${s.finished ? "Abgeschlossen" : "Läuft noch"} · ${formatHours(s.presentMinutes)} besucht von ${formatHours(s.heldMinutes)}`,
      href: `/api/bestaetigung?modul=${s.moduleId}`,
    });
  if (completedMinutes > 0)
    documents.push({
      kind: "year",
      title: `Stundenbestätigung Schuljahr ${year.name}`,
      detail: `${formatHours(completedMinutes)} von ${year.targetHours} h in ${stats.filter((r) => r.presentMinutes > 0).length} Modulen`,
      href: `/api/bestaetigung?jahr=${year.id}`,
    });
  return { year, completedMinutes, documents, missed: stats.filter((r) => r.finished && !r.successful) };
}

/** Alle Schuljahre, neuestes zuerst; Jahre ohne Anmeldung fallen weg. */
export async function studentDocuments(studentId: string): Promise<YearDocuments[]> {
  const years = await getYears();
  const perYear = await Promise.all(years.map(async (y) => ({ y, stats: await enrollmentStats(y.id, { studentId }) })));
  return perYear
    .filter((p) => p.stats.length > 0)
    .map((p) => documentsForYear(p.y, p.stats))
    .sort((a, b) => b.year.startDate.localeCompare(a.year.startDate));
}
