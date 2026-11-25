import "server-only";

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

export function appUrl(path: string): string {
  return new URL(path, env("APP_URL") ?? "http://localhost:3000").toString();
}
