import { expect, test } from "@playwright/test";
import { login, trackErrors, USERS } from "./helpers";

test("Lehrperson erfasst eine offene Anwesenheitsliste", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, USERS.teacher);
  await page.goto("/anwesenheit");
  const open = page.locator('main a[href*="/anwesenheit/"]').first();
  test.skip((await open.count()) === 0, "keine offene Liste in den Demodaten");
  await open.click();
  await page.getByRole("button", { name: "Alle übrigen anwesend" }).click();
  await page.getByRole("button", { name: "Anwesenheit speichern" }).click();
  await expect(page.getByText(/Anwesenheit gespeichert|Gespeichert/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Administration korrigiert Stunden eines Schülers", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/admin/stunden/seed-student-1");
  await page.fill("input[name=hours]", "1,5");
  await page.fill("input[name=reason]", `E2E-Test ${Date.now()}`);
  await page.getByRole("button", { name: "Korrektur speichern" }).click();
  await expect(page.getByText(/Korrektur über \+1,5 h gespeichert/)).toBeVisible();
});

test("Abschluss setzen stellt ein Zertifikat aus und Rücknahme entfernt es", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/module/seed-module-0/abschluss");
  const select = page.locator('select[aria-label^="Abschluss"]:visible').first();
  const before = await page.locator('a[href^="/api/zertifikate/"]:visible').count();
  const initial = await select.inputValue();
  await select.selectOption(initial === "PASSED" ? "OPEN" : "PASSED");
  await page.waitForTimeout(1000);
  await page.reload();
  const after = await page.locator('a[href^="/api/zertifikate/"]:visible').count();
  expect(after).toBe(initial === "PASSED" ? before - 1 : before + 1);
  await page.locator('select[aria-label^="Abschluss"]:visible').first().selectOption(initial);
});

test("Zertifikat als PDF und CSV-Exporte", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/admin/zertifikate");
  const href = await page.locator('a[href^="/api/zertifikate/"]').first().getAttribute("href");
  expect(href).toBeTruthy();
  const pdf = await page.request.get(href!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

  for (const kind of ["module", "anwesenheit", "schulweit", "stunden", "nicht-zugeteilt", "abschluesse"]) {
    const res = await page.request.get(`/api/export/${kind}`);
    expect(res.status(), kind).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    expect((await res.text()).startsWith("﻿"), kind).toBe(true);
  }
});
