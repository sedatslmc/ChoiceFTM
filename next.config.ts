import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Content-Security-Policy nur im Produktivbetrieb (next dev braucht eval für Hot Reload).
// Next.js setzt kleine Inline-Skripte für das Hydrieren, daher 'unsafe-inline' bei script-src.
if (process.env.NODE_ENV === "production") {
  securityHeaders.push({
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-src 'self'",
      "object-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  });
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Bereits besuchte Seiten 30 s im Browser zwischenspeichern: Zurück-Wechsel sind sofort da.
  // Server Actions (revalidatePath) leeren den Zwischenspeicher, Änderungen erscheinen also gleich.
  experimental: { staleTimes: { dynamic: 30 } },
  // Workers Builds setzt WORKERS_CI_COMMIT_SHA beim Bauen; /api/health zeigt so die laufende Version.
  env: { BUILD_COMMIT: (process.env.WORKERS_CI_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "lokal").slice(0, 7) },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Stellt im Entwicklungsmodus (`next dev`) die Cloudflare-Bindings (D1, R2) lokal bereit.
initOpenNextCloudflareForDev();
