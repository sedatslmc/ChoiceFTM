import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Workers Builds setzt WORKERS_CI_COMMIT_SHA beim Bauen; /api/health zeigt so die laufende Version.
  env: { BUILD_COMMIT: (process.env.WORKERS_CI_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "lokal").slice(0, 7) },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

// Stellt im Entwicklungsmodus (`next dev`) die Cloudflare-Bindings (D1, R2) lokal bereit.
initOpenNextCloudflareForDev();
