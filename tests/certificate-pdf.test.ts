import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderCertificatePdf } from "@/lib/certificate-pdf";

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
