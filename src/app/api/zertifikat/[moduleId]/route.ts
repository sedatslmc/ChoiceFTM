import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth/session";
import { renderCertificatePdf } from "@/lib/certificate-pdf";
import { enrollmentStats, getModule } from "@/lib/data";
import { formatDate, formatHours, fullName } from "@/lib/utils";

/**
 * PDF-Zertifikat für ein erfolgreich abgeschlossenes Modul (Quote ≥ 80 %).
 * Wird bei jedem Abruf neu erzeugt, daher keine eigene Tabelle.
 * Schüler laden ihr eigenes; Administratoren mit ?schueler=<id> jedes.
 */
export async function GET(request: Request, { params }: { params: Promise<{ moduleId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { moduleId } = await params;
  const requested = new URL(request.url).searchParams.get("schueler");
  const studentId = user.role === "ADMIN" && requested ? requested : user.id;
  if (user.role === "TEACHER") return new Response("Keine Berechtigung", { status: 403 });

  const mod = await getModule(moduleId);
  if (!mod) return new Response("Modul nicht gefunden", { status: 404 });
  const [stats] = await enrollmentStats(mod.schoolYearId, { moduleId, studentId });
  if (!stats?.successful) return new Response("Für dieses Modul gibt es (noch) kein Zertifikat.", { status: 404 });
  const student = await getDb().query.users.findFirst({ where: eq(schema.users.id, studentId) });
  if (!student) return new Response("Schüler nicht gefunden", { status: 404 });

  const pdf = await renderCertificatePdf({
    serial: `FTM-${mod.schoolYear.name.replace(/\W/g, "")}-${mod.number}-${student.id.slice(0, 6).toUpperCase()}`,
    studentName: fullName(student),
    moduleTitle: mod.title,
    schoolYearName: mod.schoolYear.name,
    period: `${formatDate(mod.startDate)} – ${formatDate(mod.endDate)}`,
    supervisor: mod.partner ? `${fullName(mod.teacher)} (${mod.partner})` : fullName(mod.teacher),
    hours: `${formatHours(stats.presentMinutes)} · Anwesenheit ${stats.quota} %`,
    issuedOn: formatDate(new Date()),
    schoolName: "",
    place: "",
    signerTitle: "Schulleitung",
  });
  const filename = `Zertifikat-${mod.number}-${student.lastName}-${student.firstName}.pdf`.replace(/[^\w.-]+/g, "_");
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
