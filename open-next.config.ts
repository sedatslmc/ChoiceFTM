import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig({});

// `npm run build` ruft OpenNext auf (für Cloudflare Workers Builds mit Standardbefehlen);
// OpenNext selbst baut die Next.js-App deshalb direkt über `next build`.
config.buildCommand = "npx next build";

export default config;
