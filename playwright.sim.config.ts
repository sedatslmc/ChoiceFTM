import { defineConfig, devices } from "@playwright/test";

/**
 * Lasttest / Simulation eines ganzen Schuljahres mit vielen Personen und Modulen.
 * Läuft gegen eine eigene, frische lokale Datenbank (.wrangler/sim-state), nie gegen die echte.
 * Voraussetzung: `npm run build`. Start: `npm run test:sim`.
 */
const baseURL = "http://localhost:8788";

/** Die Einführung beim ersten Login würde sonst jeden Test verdecken (eigener Test in e2e/app.spec.ts). */
const noTutorial = { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: "cftm_tutorial_off", value: "1" }] }] };

export default defineConfig({
  testDir: "./e2e-sim",
  timeout: 15 * 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL, storageState: noTutorial, trace: "off", locale: "de-DE", timezoneId: "Europe/Berlin", ...devices["Desktop Chrome"] },
  webServer: {
    command: "rm -rf .wrangler/sim-state && npx wrangler dev --port 8788 --persist-to .wrangler/sim-state",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
