import "server-only";

import { isGuestRequest } from "@/db";
import { env } from "./env";

/**
 * E-Mail-Versand über die HTTP-API von Resend (kostenlos bis 3 000 Mails/Monat).
 * Eingerichtet, wenn RESEND_API_KEY und MAIL_FROM gesetzt sind (Cloudflare → Worker →
 * Settings → Variables and Secrets). Ohne diese Variablen verschickt die App keine Mails:
 * Registrierungen werden dann nicht per Code bestätigt und „Passwort vergessen“ verweist
 * an die Administration.
 */
export function mailEnabled(): boolean {
  return Boolean(env("RESEND_API_KEY") && env("MAIL_FROM"));
}

export type Mail = { to: string; subject: string; text: string; html?: string };

const ENDPOINT = "https://api.resend.com/emails";

/** Verschickt eine Mail. Gibt false zurück, wenn der Versand nicht eingerichtet ist oder fehlschlägt. */
export async function sendMail(mail: Mail): Promise<boolean> {
  return (await sendMails([mail])) > 0;
}

/** Verschickt mehrere Mails (Resend-Batch, je 100). Gibt die Zahl der verschickten Mails zurück. */
export async function sendMails(mails: Mail[]): Promise<number> {
  const key = env("RESEND_API_KEY");
  const from = env("MAIL_FROM");
  if (!key || !from || !mails.length) return 0;
  // Gastzugang: Die Testumgebung verschickt nie echte Mails.
  if (await isGuestRequest()) return 0;
  let sent = 0;
  for (let i = 0; i < mails.length; i += 100) {
    const part = mails.slice(i, i + 100).map((m) => ({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html ?? htmlMail(m.text) }));
    try {
      const res = await fetch(part.length === 1 ? ENDPOINT : `${ENDPOINT}/batch`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(part.length === 1 ? part[0] : part),
      });
      if (res.ok) sent += part.length;
      else console.error("Mailversand fehlgeschlagen", res.status, await res.text());
    } catch (error) {
      console.error("Mailversand fehlgeschlagen", error);
    }
  }
  return sent;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Schlichtes HTML im Stil der App aus Klartext (Absätze, ein hervorgehobener Code). */
function htmlMail(text: string): string {
  const body = text
    .split(/\n{2,}/)
    .map((p) =>
      /^\d{6}$/.test(p.trim())
        ? `<p style="font-size:30px;font-weight:700;letter-spacing:8px;margin:18px 0;color:#0071e3">${p.trim()}</p>`
        : `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
  return `<!doctype html><html lang="de"><body style="margin:0;background:#eceef3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1d1d1f">
<div style="max-width:480px;margin:32px auto;background:#fff;border-radius:22px;padding:28px 28px 18px;box-shadow:0 8px 24px -8px rgba(30,35,60,.15)">
<p style="font-size:17px;font-weight:700;margin:0 0 18px">Choice<span style="color:#0071e3">FTM</span></p>${body}
<p style="margin:22px 0 0;font-size:12px;color:#86868b">Diese Mail wurde automatisch von ChoiceFTM verschickt.</p></div></body></html>`;
}
