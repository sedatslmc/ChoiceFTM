import { expect, test } from "@playwright/test";
import { ADMIN, GRADUATE, login, STUDENT, TEACHER } from "./helpers";

test.describe("Anmeldung und Rollen", () => {
  test("ohne Login geht es zur Anmeldung, falsches Passwort wird abgewiesen", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("E-Mail-Adresse").fill(ADMIN);
    await page.getByLabel("Passwort").fill("falsch-falsch-1");
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText("E-Mail-Adresse oder Passwort ist falsch.")).toBeVisible();
  });

  test("Schüler sehen keine Verwaltungsseiten", async ({ page }) => {
    await login(page, STUDENT);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/dashboard/);
    const res = await page.request.get("/api/export/stunden");
    expect(res.status()).toBe(403);
  });

  test("CSV-Export ohne Login ist gesperrt", async ({ request }) => {
    const res = await request.get("/api/export/module", { maxRedirects: 0 });
    expect([307, 401]).toContain(res.status());
  });
});

test.describe("Administrator", () => {
  test("Dashboard zeigt Kennzahlen und Zuteilung", async ({ page }) => {
    await login(page, ADMIN);
    await expect(page.getByText("Zu wenig zugeteilt").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Stunden je Schüler" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Personen" })).toBeVisible();
  });

  test("legt ein Modul mit individuellen Terminen an und trägt einen Schüler ein", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/module/neu");
    await page.getByLabel("Titel").fill("E2E Kochkurs");
    await page.getByLabel("Verantwortliche Lehrperson").selectOption({ label: "Lehrer, Thomas" });
    await page.getByLabel("Beginn").fill("2027-01-10");
    await page.getByLabel("Ende").fill("2027-01-31");
    await page.getByLabel("Rhythmus").selectOption("CUSTOM");
    await page.getByLabel("Daten").fill("10.01.2027\n17.01.2027\n2027-01-31");
    await page.getByRole("button", { name: "Modul anlegen" }).click();
    await expect(page.getByText("Modul angelegt mit 3 Terminen.")).toBeVisible();
    await page.getByText("+ Schüler eintragen").click();
    await page.getByLabel("Schüler").selectOption({ index: 1 });
    await page.getByRole("button", { name: "Eintragen" }).click();
    await expect(page.getByText("Eingetragen.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Teilnehmer (1)" })).toBeVisible();
  });

  test("lädt alle sechs CSV-Exporte", async ({ page }) => {
    await login(page, ADMIN);
    for (const art of ["module", "teilnehmer", "stunden", "nicht-zugeteilt", "erfolgreich", "anwesenheit"]) {
      const res = await page.request.get(`/api/export/${art}`);
      expect(res.status(), art).toBe(200);
      expect(res.headers()["content-type"]).toContain("text/csv");
      expect((await res.text()).split("\r\n").length, art).toBeGreaterThan(2);
    }
  });
});

test.describe("Lehrperson", () => {
  test("erfasst die Anwesenheit eines Termins", async ({ page }) => {
    await login(page, TEACHER);
    await expect(page.getByText(/Anwesenheit eintragen/)).toBeVisible();
    await page.goto("/module");
    await page.getByRole("link", { name: "Fußball-AG" }).click();
    await page.getByRole("link", { name: "Erfassen" }).last().click();
    await page.getByRole("button", { name: "Alle anwesend" }).click();
    await page.getByRole("button", { name: "Anwesenheit speichern" }).click();
    await expect(page.getByText(/Anwesenheit für \d+ Teilnehmer gespeichert/)).toBeVisible();
  });

  test("sieht nur eigene Module", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module");
    await expect(page.getByRole("link", { name: "Fußball-AG" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Schultheater" })).toHaveCount(0);
  });
});

test.describe("Schüler", () => {
  test("meldet sich an und wieder ab; volle Module sind gesperrt @mobile", async ({ page }) => {
    await login(page, STUDENT);
    await expect(page.getByText(/Deine Stunden im Schuljahr/)).toBeVisible();
    await page.goto("/module");
    const row = page.getByRole("row", { name: /Robotik/ });
    await row.getByRole("button", { name: "Anmelden" }).click();
    await expect(row.getByText(/angemeldet/).first()).toBeVisible();
    await row.getByRole("button", { name: "Abmelden" }).click();
    await expect(row.getByRole("button", { name: "Anmelden" })).toBeVisible();
    await expect(page.getByRole("row", { name: /Schultheater/ }).getByRole("button", { name: "Anmelden" })).toBeDisabled();
  });

  test("lädt das Zertifikat eines erfolgreichen Moduls", async ({ page }) => {
    await login(page, GRADUATE);
    await page.goto("/dashboard");
    const link = page.getByRole("link", { name: "Zertifikat" }).first();
    await expect(link).toBeVisible();
    const res = await page.request.get((await link.getAttribute("href"))!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
  });
});
