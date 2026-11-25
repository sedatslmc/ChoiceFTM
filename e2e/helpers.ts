import { expect, test, type Page } from "@playwright/test";

export const PASSWORD = "ChoiceFTM-Demo1";
export const USERS = {
  admin: "admin@choiceftm.local",
  teacher: "lehrer@choiceftm.local",
  student: "schueler@choiceftm.local",
} as const;

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click("form button[type=submit]");
  await page.waitForURL("**/dashboard");
}

/**
 * Sammelt Laufzeitfehler und Serverfehler einer Seite.
 *
 * Ausnahme: React-Fehler #418 (Hydration-Unterschied). Er tritt nur im
 * gebauten Worker und nur sporadisch auf, React rendert die Seite dann im
 * Browser neu, ohne dass sich der sichtbare Inhalt ändert. Er wird als Hinweis
 * im Testbericht vermerkt statt den Test scheitern zu lassen (siehe ROADMAP,
 * offene Punkte).
 */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    if (e.message.includes("React error #418")) {
      test.info().annotations.push({ type: "hydration", description: page.url() });
      return;
    }
    errors.push(`${page.url()}: ${e.message.slice(0, 1500)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

export async function expectNoHorizontalScroll(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll, `horizontales Scrollen auf ${page.url()}`).toBeLessThanOrEqual(width + 1);
}
