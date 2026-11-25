import "server-only";

import { headers } from "next/headers";

import { env } from "@/lib/env";

type Mail = { to: string; subject: string; text: string };

/**
 * Versendet eine E-Mail über die HTTP-API von Resend (funktioniert in Cloudflare
 * Workers, kostenloses Kontingent). Ohne RESEND_API_KEY wird die E-Mail in der
 * Konsole ausgegeben – praktisch für die lokale Entwicklung.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const apiKey = env("RESEND_API_KEY");
  if (!apiKey) {
    console.info(`\n[mail] An: ${mail.to}\n[mail] Betreff: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env("MAIL_FROM") ?? "ChoiceFTM <no-reply@example.org>",
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
      }),
    });
    if (!res.ok) console.error("[mail] Versand fehlgeschlagen", res.status, await res.text());
  } catch (error) {
    // Der Ablauf (z. B. Passwort vergessen) soll nicht scheitern, wenn der Versand fehlschlägt.
    console.error("[mail] Versand fehlgeschlagen", error);
  }
}

export async function appUrl(path: string): Promise<string> {
  const configured = env("APP_URL");
  if (configured) return new URL(path, configured).toString();
  // Ohne APP_URL: Adresse der aktuellen Anfrage (bei Cloudflare ist der Host durch das Routing festgelegt).
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return new URL(path, `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`).toString();
  } catch {
    // außerhalb eines Requests
  }
  return new URL(path, "http://localhost:3000").toString();
}
