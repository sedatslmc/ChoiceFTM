import "server-only";

import nodemailer from "nodemailer";

type Mail = { to: string; subject: string; text: string; html?: string };

const transport = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
        : undefined,
    })
  : null;

/** Versendet eine E-Mail. Ohne SMTP-Konfiguration wird sie in der Konsole ausgegeben. */
export async function sendMail(mail: Mail): Promise<void> {
  if (!transport) {
    console.info(`\n[mail] An: ${mail.to}\n[mail] Betreff: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  try {
    await transport.sendMail({ from: process.env.MAIL_FROM ?? "ChoiceFTM <no-reply@localhost>", ...mail });
  } catch (error) {
    // Der Ablauf (z. B. Passwort vergessen) soll nicht scheitern, wenn der Mailserver fehlt.
    console.error("[mail] Versand fehlgeschlagen", error);
    console.info(`[mail] Inhalt für ${mail.to}:\n${mail.text}`);
  }
}

export function appUrl(path: string): string {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return new URL(path, base).toString();
}
