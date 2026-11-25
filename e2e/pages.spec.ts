import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, login, trackErrors, USERS } from "./helpers";

/** Alle Hauptseiten je Rolle: laden ohne Fehler, auf dem Handy ohne seitliches Scrollen. */
const PAGES = {
  admin: [
    "/dashboard",
    "/admin/benutzer",
    "/admin/schuljahre",
    "/module",
    "/module/seed-module-0",
    "/module/seed-module-0/teilnehmer",
    "/module/seed-module-0/anwesenheit",
    "/module/seed-module-3/abschluss",
    "/termine",
    "/admin/anmeldungen",
    "/admin/anmeldungen/nicht-zugeteilt",
    "/admin/stunden",
    "/admin/stunden/seed-student-0",
    "/anwesenheit",
    "/auswertungen",
    "/admin/zertifikate",
    "/admin/einstellungen",
    "/profil",
  ],
  teacher: ["/dashboard", "/module", "/teilnehmer", "/anwesenheit", "/auswertungen", "/termine", "/module/seed-module-0/anwesenheit", "/profil"],
  student: ["/dashboard", "/schueler/module", "/schueler/module/seed-module-0", "/schueler/anmeldungen", "/schueler/stunden", "/schueler/zertifikate", "/profil"],
} as const;

for (const [role, paths] of Object.entries(PAGES) as [keyof typeof PAGES, readonly string[]][]) {
  test(`${role}: alle Seiten laden @mobile`, async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, USERS[role]);
    for (const path of paths) {
      const res = await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(res?.status(), path).toBeLessThan(400);
      await expect(page.locator("main h1").first(), path).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    expect(errors).toEqual([]);
  });
}

test("Lehrperson sieht fremde Module nicht", async ({ page }) => {
  await login(page, USERS.teacher);
  const res = await page.goto("/module/seed-module-2/anwesenheit");
  expect(res?.status()).toBe(404);
});
