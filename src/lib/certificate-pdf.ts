import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type CertificateData = {
  serial: string;
  studentName: string;
  moduleTitle: string;
  schoolYearName: string;
  period: string;
  supervisor: string;
  hours: string | null;
  issuedOn: string;
  schoolName: string;
  place: string;
  signerTitle: string;
};

const INK = rgb(0.11, 0.13, 0.17);
const MUTED = rgb(0.42, 0.45, 0.5);
const ACCENT = rgb(0.18, 0.36, 0.86);

/** Text zentriert setzen und bei Bedarf auf mehrere Zeilen umbrechen. */
function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, maxWidth = 440): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  const { width } = page.getSize();
  for (const l of lines) {
    page.drawText(l, { x: (width - font.widthOfTextAtSize(l, size)) / 2, y, size, font, color });
    y -= size * 1.3;
  }
  return y;
}

/**
 * Teilnahmezertifikat als A4-PDF (Kapitel 7 der Spezifikation). Nutzt nur die
 * PDF-Standardschriften, damit keine Schriftdateien eingebettet werden müssen.
 */
export async function renderCertificatePdf(d: CertificateData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Zertifikat ${d.moduleTitle} – ${d.studentName}`);
  doc.setAuthor(d.schoolName || "ChoiceFTM");
  doc.setCreator("ChoiceFTM");
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Rahmen
  page.drawRectangle({ x: 28, y: 28, width: width - 56, height: height - 56, borderColor: ACCENT, borderWidth: 1.5 });
  page.drawRectangle({ x: 34, y: 34, width: width - 68, height: height - 68, borderColor: rgb(0.85, 0.88, 0.95), borderWidth: 0.75 });

  let y = height - 110;
  if (d.schoolName) y = centered(page, d.schoolName.toUpperCase(), y, bold, 12, MUTED) - 30;
  else y -= 30;

  y = centered(page, "Zertifikat", y, bold, 40, INK) - 6;
  page.drawRectangle({ x: width / 2 - 30, y, width: 60, height: 2.5, color: ACCENT });
  y -= 50;

  y = centered(page, "Hiermit wird bestätigt, dass", y, regular, 13, MUTED) - 16;
  y = centered(page, d.studentName, y, bold, 28, INK) - 18;
  y = centered(page, "das Modul", y, regular, 13, MUTED) - 12;
  y = centered(page, `„${d.moduleTitle}“`, y, bold, 20, ACCENT) - 14;
  y = centered(page, `im Schuljahr ${d.schoolYearName} erfolgreich besucht hat.`, y, regular, 13, MUTED) - 50;

  // Eckdaten
  const facts: [string, string][] = [
    ["Zeitraum", d.period],
    ["Betreuung", d.supervisor],
    ...(d.hours ? ([["Umfang", d.hours]] as [string, string][]) : []),
    ["Zertifikatsnummer", d.serial],
  ];
  const labelX = 150;
  const valueX = 270;
  for (const [label, value] of facts) {
    page.drawText(label, { x: labelX, y, size: 11, font: regular, color: MUTED });
    page.drawText(value, { x: valueX, y, size: 11, font: bold, color: INK });
    y -= 22;
  }

  // Ort, Datum und Unterschrift
  const baseY = 150;
  page.drawText([d.place, d.issuedOn].filter(Boolean).join(", "), { x: 90, y: baseY + 8, size: 11, font: regular, color: INK });
  page.drawLine({ start: { x: 90, y: baseY }, end: { x: 260, y: baseY }, thickness: 0.75, color: MUTED });
  page.drawText("Ort, Datum", { x: 90, y: baseY - 15, size: 9, font: regular, color: MUTED });
  page.drawLine({ start: { x: width - 260, y: baseY }, end: { x: width - 90, y: baseY }, thickness: 0.75, color: MUTED });
  page.drawText(d.signerTitle, { x: width - 260, y: baseY - 15, size: 9, font: regular, color: MUTED });

  const footer = "Ausgestellt mit ChoiceFTM";
  page.drawText(footer, { x: (width - regular.widthOfTextAtSize(footer, 8)) / 2, y: 50, size: 8, font: regular, color: MUTED });

  return doc.save();
}
