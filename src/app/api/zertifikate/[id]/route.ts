import { getCurrentUser } from "@/lib/auth/session";
import { canManageModule } from "@/lib/auth/permissions";
import { renderCertificatePdf } from "@/lib/certificate-pdf";
import { getCertificate } from "@/lib/services/completions";
import { getCertificateSettings } from "@/lib/services/settings";
import { formatDate, fullName, minutesToHours } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** Zertifikat als PDF: für Administration, die betreuende Lehrperson und den Schüler selbst. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  const cert = await getCertificate(id);
  const allowed =
    cert &&
    (user.role === "STUDENT" ? cert.studentId === user.id : canManageModule(user, cert.module.supervisors.map((s) => s.userId)));
  if (!cert || !allowed) return new Response("Nicht gefunden", { status: 404 });

  const settings = await getCertificateSettings();
  const mod = cert.module;
  const lead = mod.supervisors.find((s) => s.isLead) ?? mod.supervisors[0];
  const supervisor = [lead ? fullName(lead.user) : null, mod.provider && mod.provider.type === "EXTERNAL" ? mod.provider.name : null].filter(Boolean).join(", ");
  const hours = minutesToHours(cert.creditedMinutes);
  const pdf = await renderCertificatePdf({
    serial: cert.serial,
    studentName: fullName(cert.student),
    moduleTitle: mod.title,
    schoolYearName: mod.schoolYear.name,
    period: mod.endDate && mod.endDate !== mod.startDate ? `${formatDate(mod.startDate)} – ${formatDate(mod.endDate)}` : formatDate(mod.startDate),
    supervisor: supervisor || settings.schoolName || "–",
    hours: settings.showHours && hours > 0 ? `${String(hours).replace(".", ",")} Stunden` : null,
    issuedOn: formatDate(cert.issuedAt),
    schoolName: settings.schoolName,
    place: settings.place,
    signerTitle: settings.signerTitle,
  });
  const download = new URL(request.url).searchParams.has("download");
  const filename = `Zertifikat_${cert.serial}.pdf`;
  return new Response(pdf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
