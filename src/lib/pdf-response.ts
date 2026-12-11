/**
 * PDF-Antwort: ?ansicht=1 öffnet das PDF im Browser, sonst wird es heruntergeladen.
 */
export function pdfResponse(request: Request, pdf: Uint8Array, filename: string): Response {
  const inline = new URL(request.url).searchParams.get("ansicht") === "1";
  const safe = filename.replace(/[^\w.-]+/g, "_");
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safe}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
