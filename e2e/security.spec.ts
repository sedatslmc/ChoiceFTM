import { expect, test } from "@playwright/test";
import { login, USERS } from "./helpers";

test("Sicherheits-Header sind gesetzt", async ({ request }) => {
  const res = await request.get("/login");
  const h = res.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("Exporte und Zertifikate brauchen eine Anmeldung", async ({ request }) => {
  for (const path of ["/api/export/stunden", "/api/zertifikate/seed-certificate-0-3"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect([307, 401], path).toContain(res.status());
    if (res.status() === 307) expect(res.headers()["location"]).toContain("/login");
  }
});

test("Schüler: keine Exporte, keine fremden Zertifikate", async ({ page }) => {
  await login(page, USERS.student);
  expect((await page.request.get("/api/export/module")).status()).toBe(404);
  expect((await page.request.get("/api/export/stunden")).status()).toBe(404);
  const foreign = await page.request.get("/api/zertifikate/seed-certificate-0-3");
  expect(foreign.status()).toBe(404);
});

test("Lehrperson: nur Exporte der eigenen Module", async ({ page }) => {
  await login(page, USERS.teacher);
  expect((await page.request.get("/api/export/stunden")).status()).toBe(404);
  expect((await page.request.get("/api/export/teilnehmer?modul=seed-module-2")).status()).toBe(404);
  expect((await page.request.get("/api/export/teilnehmer?modul=seed-module-0")).status()).toBe(200);
});

test("Login-Begrenzung greift nach 5 Fehlversuchen", async ({ page }) => {
  const email = `niemand-${Date.now()}@choiceftm.local`;
  await page.goto("/login");
  for (let i = 0; i < 6; i++) {
    await page.fill("#email", email);
    await page.fill("#password", "falsch-falsch-1");
    await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), page.click("form button[type=submit]")]);
  }
  await expect(page.getByText(/Zu viele fehlgeschlagene Versuche/)).toBeVisible();
});
