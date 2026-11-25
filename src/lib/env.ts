import "server-only";

import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Liest eine Umgebungsvariable aus den Worker-Bindings bzw. .dev.vars. */
export function env(key: "APP_URL" | "MAIL_FROM" | "RESEND_API_KEY" | "SETUP_CODE"): string | undefined {
  try {
    const value = (getCloudflareContext().env as unknown as Record<string, string | undefined>)[key];
    if (value) return value;
  } catch {
    // außerhalb eines Requests (z. B. Build)
  }
  return process.env[key];
}
