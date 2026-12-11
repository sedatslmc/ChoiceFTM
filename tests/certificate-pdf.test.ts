import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderCertificatePdf, renderConfirmationPdf } from "@/lib/certificate-pdf";

describe("renderCertificatePdf", () => {
  it("erzeugt ein einseitiges PDF auch mit Umlauten", async () => {
    const bytes = await renderCertificatePdf({
      serial: "FTM-2026-ABCDEF",
      studentName: "Jürgen Müßig",
      moduleTitle: "Experimentierwerkstatt Chemie – Grundlagen der Analytik für Fortgeschrittene",
      schoolYearName: "2026/27",
      period: "06.10.2026 – 01.06.2027",
      supervisor: "Martin Wolf",
      hours: "20 Stunden",
      issuedOn: "25.11.2026",
      schoolName: "Gymnasium Beispielstadt",
      place: "Beispielstadt",
      signerTitle: "Schulleitung",
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toContain("Jürgen Müßig");
  });
});

describe("renderConfirmationPdf", () => {
  it("erzeugt eine einseitige Kurzbestätigung mit langen Modulnamen", async () => {
    const bytes = await renderConfirmationPdf({
      serial: "SB-202627-ABCDEF",
      kind: "Stundenbestätigung",
      studentName: "Jürgen Müßig",
      className: "3aWF",
      schoolYearName: "2026/27",
      intro: "Jürgen Müßig hat im Schuljahr 2026/27 bis zum 11.12.2026 folgende Wahlmodule besucht:",
      rows: Array.from({ length: 30 }, (_, i) => ({
        module: `Experimentierwerkstatt Chemie – Grundlagen der Analytik ${i}`,
        period: "06.10.2026 – 01.06.2027",
        hours: "12,5 h",
        attendance: "90 % (läuft)",
      })),
      summary: "Gesamt besucht: 42 h von 175 h Jahresziel",
      issuedOn: "11.12.2026",
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Stundenbestätigung – Jürgen Müßig");
  });
});
