import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-End-Tests gegen die gebaute App im Cloudflare-Laufzeitsystem.
 * Voraussetzung: `npm run db:setup` (lokale D1 mit Demodaten) und `npm run build`.
 * Start: `npm run test:e2e` (startet `wrangler dev` selbst, falls nicht schon aktiv).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:8787";

/** Die Einführung beim ersten Login würde sonst jeden Test verdecken (eigener Test in e2e/app.spec.ts). */
const noTutorial = { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: "cftm_tutorial_off", value: "1" }] }] };

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL, storageState: noTutorial, trace: "off", locale: "de-DE", timezoneId: "Europe/Berlin" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npx wrangler dev --port 8787", url: `${baseURL}/api/health`, reuseExistingServer: true, timeout: 120_000 },
});
