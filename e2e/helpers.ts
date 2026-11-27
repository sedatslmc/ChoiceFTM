import { expect, type Page } from "@playwright/test";

export const PASSWORD = "ChoiceFTM-Demo1";
export const ADMIN = "admin@choiceftm.local";
export const TEACHER = "lehrer@choiceftm.local";
export const STUDENT = "schueler@choiceftm.local";
/** Schüler im bereits abgeschlossenen Modul "Erste Hilfe Grundkurs" (80 % anwesend) */
export const GRADUATE = "jonas.gruber@choiceftm.local";

export async function login(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByLabel("Passwort").fill(PASSWORD);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}
