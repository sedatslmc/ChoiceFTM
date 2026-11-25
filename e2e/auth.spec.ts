import { expect, test } from "@playwright/test";
import { login, USERS } from "./helpers";

test.describe("Anmeldung und Zugriffsschutz", () => {
  test("geschützte Seiten leiten zur Anmeldung", async ({ page }) => {
    await page.goto("/admin/benutzer");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fbenutzer/);
  });

  test("falsches Passwort zeigt eine neutrale Meldung", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#email", USERS.admin);
    await page.fill("#password", "falsch-falsch-1");
    await page.click("form button[type=submit]");
    await expect(page.getByText("E-Mail-Adresse oder Passwort ist falsch.")).toBeVisible();
  });

  test("Einrichtung ist gesperrt, sobald Konten existieren", async ({ page }) => {
    await page.goto("/einrichtung");
    await expect(page).toHaveURL(/\/login/);
  });

  test("Schüler kommen nicht in den Verwaltungsbereich", async ({ page }) => {
    await login(page, USERS.student);
    await page.goto("/admin/stunden");
    await expect(page).toHaveURL(/fehler=keine-berechtigung/);
  });

  test("Abmelden beendet die Sitzung", async ({ page }) => {
    await login(page, USERS.teacher);
    await page.locator("button[aria-label=Abmelden]:visible").first().click();
    await page.waitForURL("**/login");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
