import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth/session";
import { renderConfirmationPdf } from "@/lib/certificate-pdf";
import { enrollmentStats, getModule, getYears, classInYear } from "@/lib/data";
import { pdfResponse } from "@/lib/pdf-response";
import { formatDate, formatHours, fullName } from "@/lib/utils";
import { getNow } from "@/lib/clock";

/**
 * Kurzbestätigung als PDF, aus den erfassten Anwesenheiten erzeugt:
 *   ?modul=<id>  Teilnahmebestätigung für ein Modul (auch während es noch läuft)
 *   ?jahr=<id>   Stundenbestätigung für alle Module eines Schuljahres
 * Schüler laden ihre eigene; Administratoren mit ?schueler=<id> jede.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  if (user.role === "TEACHER") return new Response("Keine Berechtigung", { status: 403 });
  const url = new URL(request.url);
  const requested = url.searchParams.get("schueler");
  const studentId = user.role === "ADMIN" && requested ? requested : user.id;
  const student = await (await getDb()).query.users.findFirst({ where: eq(schema.users.id, studentId) });
  if (!student) return new Response("Schüler nicht gefunden", { status: 404 });

  const moduleId = url.searchParams.get("modul");
  const yearId = url.searchParams.get("jahr");
  const today = formatDate(new Date(await getNow()));
  const row = (s: Awaited<ReturnType<typeof enrollmentStats>>[number]) => ({
    module: s.title,
    period: `${formatDate(s.startDate)} – ${formatDate(s.endDate)}`,
    hours: formatHours(s.presentMinutes),
    attendance: s.quota === null ? "–" : `${s.quota} %${s.finished ? "" : " (läuft)"}`,
  });

  if (moduleId) {
    const mod = await getModule(moduleId);
    if (!mod) return new Response("Modul nicht gefunden", { status: 404 });
    const [s] = await enrollmentStats(mod.schoolYearId, { moduleId, studentId });
    if (!s || s.presentMinutes <= 0) return new Response("Für dieses Modul gibt es noch keine besuchten Stunden.", { status: 404 });
    const pdf = await renderConfirmationPdf({
      serial: `KB-${mod.schoolYear.name.replace(/\W/g, "")}-${mod.number}-${student.id.slice(0, 6).toUpperCase()}`,
      kind: "Teilnahmebestätigung",
      studentName: fullName(student),
      className: await classInYear(student, mod.schoolYearId),
      schoolYearName: mod.schoolYear.name,
      intro: `${fullName(student)} ${s.finished ? "hat" : "nimmt"} am Wahlmodul „${mod.title}“ bei ${fullName(mod.teacher)}${
        mod.partner ? ` (${mod.partner})` : ""
      } ${s.finished ? "teilgenommen" : "teil"}. Bis zum ${today} wurden ${formatHours(s.presentMinutes)} von ${formatHours(s.heldMinutes)} besucht.`,
      rows: [row(s)],
      summary: s.successful ? "Das Modul wurde erfolgreich abgeschlossen (Anwesenheit ab 80 %)." : null,
      issuedOn: today,
    });
    return pdfResponse(request, pdf, `Teilnahmebestaetigung-${mod.number}-${student.lastName}-${student.firstName}.pdf`);
  }

  if (yearId) {
    const year = (await getYears()).find((y) => y.id === yearId);
    if (!year) return new Response("Schuljahr nicht gefunden", { status: 404 });
    const stats = (await enrollmentStats(year.id, { studentId })).filter((s) => s.presentMinutes > 0);
    if (stats.length === 0) return new Response("In diesem Schuljahr gibt es noch keine besuchten Stunden.", { status: 404 });
    const total = stats.reduce((sum, s) => sum + s.presentMinutes, 0);
    const pdf = await renderConfirmationPdf({
      serial: `SB-${year.name.replace(/\W/g, "")}-${student.id.slice(0, 6).toUpperCase()}`,
      kind: "Stundenbestätigung",
      studentName: fullName(student),
      className: await classInYear(student, year.id),
      schoolYearName: year.name,
      intro: `${fullName(student)} hat im Schuljahr ${year.name} bis zum ${today} folgende Wahlmodule besucht:`,
      rows: stats.map(row),
      summary: `Gesamt besucht: ${formatHours(total)} von ${year.targetHours} h Jahresziel`,
      issuedOn: today,
    });
    return pdfResponse(request, pdf, `Stundenbestaetigung-${year.name}-${student.lastName}-${student.firstName}.pdf`);
  }

  return new Response("Bitte ?modul= oder ?jahr= angeben.", { status: 400 });
}
