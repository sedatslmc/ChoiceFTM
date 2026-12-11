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

// Kurzbestätigung ─────────────────────────────────────────────────────────────

export type ConfirmationData = {
  serial: string;
  /** z. B. "Teilnahmebestätigung" oder "Stundenbestätigung" */
  kind: string;
  studentName: string;
  className: string | null;
  schoolYearName: string;
  intro: string;
  rows: { module: string; period: string; hours: string; attendance: string }[];
  /** Zusammenfassung unter der Tabelle, z. B. "Gesamt besucht: 42 h von 175 h" */
  summary: string | null;
  issuedOn: string;
};

/** Text auf eine Breite kürzen (mit …), damit Tabellenzellen nicht überlaufen. */
function fit(text: string, font: PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}…`, size) > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Linksbündigen Text auf mehrere Zeilen umbrechen; liefert die nächste freie y-Position. */
function paragraph(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, maxWidth: number, color = INK): number {
  let line = "";
  for (const w of text.split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
      page.drawText(line, { x, y, size, font, color });
      y -= size * 1.45;
      line = w;
    } else line = next;
  }
  if (line) page.drawText(line, { x, y, size, font, color });
  return y - size * 1.45;
}

/**
 * Kurzbestätigung als A4-PDF: kurze, sachliche Bestätigung der besuchten Stunden
 * (für ein Modul oder ein ganzes Schuljahr), z. B. für Bewerbungen oder als Nachweis
 * bei laufenden Modulen, für die es noch kein Zertifikat gibt.
 */
export async function renderConfirmationPdf(d: ConfirmationData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${d.kind} – ${d.studentName}`);
  doc.setAuthor("ChoiceFTM");
  doc.setCreator("ChoiceFTM");
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const left = 64;
  const right = width - 64;
  const inner = right - left;

  page.drawRectangle({ x: 0, y: height - 10, width, height: 10, color: ACCENT });
  page.drawText("ChoiceFTM · Wahlmodule", { x: left, y: height - 60, size: 10, font: bold, color: ACCENT });
  const no = `Nr. ${d.serial}`;
  page.drawText(no, { x: right - regular.widthOfTextAtSize(no, 9), y: height - 60, size: 9, font: regular, color: MUTED });

  let y = height - 120;
  page.drawText("Kurzbestätigung", { x: left, y, size: 28, font: bold, color: INK });
  y -= 24;
  page.drawText(`${d.kind} · Schuljahr ${d.schoolYearName}`, { x: left, y, size: 12, font: regular, color: MUTED });
  y -= 44;

  page.drawText(d.studentName, { x: left, y, size: 16, font: bold, color: INK });
  if (d.className) {
    const nameWidth = bold.widthOfTextAtSize(d.studentName, 16);
    page.drawText(`Klasse ${d.className}`, { x: left + nameWidth + 12, y: y + 1, size: 11, font: regular, color: MUTED });
  }
  y -= 28;
  y = paragraph(page, d.intro, left, y, regular, 11, inner) - 14;

  // Tabelle
  const cols = [
    { label: "Modul", x: left, w: 200 },
    { label: "Zeitraum", x: left + 206, w: 130 },
    { label: "Besucht", x: left + 342, w: 60 },
    { label: "Anwesenheit", x: left + 404, w: inner - 404 },
  ];
  page.drawRectangle({ x: left - 8, y: y - 7, width: inner + 16, height: 22, color: rgb(0.94, 0.95, 0.98) });
  cols.forEach((c) => page.drawText(c.label, { x: c.x, y, size: 9, font: bold, color: MUTED }));
  y -= 24;
  for (const r of d.rows.slice(0, 22)) {
    const cells = [r.module, r.period, r.hours, r.attendance];
    cols.forEach((c, i) => page.drawText(fit(cells[i]!, i === 0 ? bold : regular, 10, c.w), { x: c.x, y, size: 10, font: i === 0 ? bold : regular, color: INK }));
    y -= 8;
    page.drawLine({ start: { x: left - 8, y }, end: { x: right + 8, y }, thickness: 0.5, color: rgb(0.88, 0.9, 0.93) });
    y -= 14;
  }
  if (d.summary) {
    y -= 6;
    page.drawText(d.summary, { x: left, y, size: 11, font: bold, color: INK });
    y -= 18;
  }

  const baseY = 140;
  page.drawText(`Ausgestellt am ${d.issuedOn}`, { x: left, y: baseY + 8, size: 11, font: regular, color: INK });
  page.drawLine({ start: { x: left, y: baseY }, end: { x: left + 170, y: baseY }, thickness: 0.75, color: MUTED });
  page.drawText("Datum", { x: left, y: baseY - 15, size: 9, font: regular, color: MUTED });
  page.drawLine({ start: { x: right - 170, y: baseY }, end: { x: right, y: baseY }, thickness: 0.75, color: MUTED });
  page.drawText("Unterschrift Lehrperson / Schulleitung", { x: right - 170, y: baseY - 15, size: 9, font: regular, color: MUTED });

  const footer = "Automatisch erstellt mit ChoiceFTM. Grundlage sind die erfassten Anwesenheiten zum Ausstellungsdatum.";
  page.drawText(footer, { x: (width - regular.widthOfTextAtSize(footer, 8)) / 2, y: 50, size: 8, font: regular, color: MUTED });

  return doc.save();
}
