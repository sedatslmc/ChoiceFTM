/**
 * CSV für Excel im deutschsprachigen Raum: Semikolon als Trenner, UTF-8 mit BOM,
 * Zeilenende CRLF. Werte, die mit =, +, -, @ beginnen, werden entschärft, damit
 * Tabellenprogramme sie nicht als Formel ausführen (CSV-Injection).
 */
export type CsvValue = string | number | boolean | null | undefined | Date;

function cell(v: CsvValue): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString() : typeof v === "boolean" ? (v ? "ja" : "nein") : String(v);
  if (typeof v === "number") s = s.replace(".", ",");
  else if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  return "﻿" + [headers, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export function csvResponse(filename: string, body: string): Response {
  const safe = filename.replace(/[^\w.-]+/g, "_");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safe}"`,
      "Cache-Control": "no-store",
    },
  });
}
