import { expect, test, type Page } from "@playwright/test";
import { ADMIN, GRADUATE, login, STUDENT, TEACHER } from "./helpers";

/** „+ Schüler eintragen“ aufklappen; bei Modulen ohne Teilnehmer ist der Bereich schon offen. */
async function openEnrollForm(page: Page) {
  const details = page.locator("details", { hasText: "+ Schüler eintragen" });
  if ((await details.getAttribute("open")) === null) await page.getByText("+ Schüler eintragen").click();
}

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

  test("Schüler registrieren sich selbst nur mit der Schul-E-Mail", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Jetzt registrieren" }).click();
    await page.getByLabel("Schul-E-Mail-Adresse").fill("e2e.test@gmail.com");
    await page.getByLabel("Passwort", { exact: true }).fill("Geheim12345");
    await page.getByLabel("Passwort wiederholen").fill("Geheim12345");
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await expect(page.getByText(/Bitte deine Schul-E-Mail-Adresse verwenden/)).toBeVisible();
    const email = `e2e.neu${Date.now()}@student.htldornbirn.at`;
    await page.getByLabel("Schul-E-Mail-Adresse").fill(email);
    await expect(page.getByLabel("Vorname")).toHaveValue("E2e");
    await page.getByLabel("Klasse").selectOption("3b");
    await page.getByLabel("Passwort", { exact: true }).fill("Geheim12345");
    await page.getByLabel("Passwort wiederholen").fill("Geheim12345");
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Hallo E2e")).toBeVisible();
    await page.goto("/profil");
    await expect(page.getByText("3b", { exact: true })).toBeVisible();
  });

    test("CSV-Export ohne Login ist gesperrt", async ({ request }) => {
    const res = await request.get("/api/export/module", { maxRedirects: 0 });
    expect([307, 401]).toContain(res.status());
  });
});

test.describe("Administrator", () => {
  test("Übersicht zeigt, was zu erledigen ist, und die Termine von heute", async ({ page }) => {
    await login(page, ADMIN);
    await expect(page.getByRole("heading", { name: "Übersicht" })).toBeVisible();
    await expect(page.getByText("Zu erledigen")).toBeVisible();
    // Fehlende Anwesenheit führt direkt zum Termin
    await page.getByText("Anwesenheit nicht eingetragen").click();
    await page.locator("details[open] ul a").first().click();
    await expect(page).toHaveURL(/\/module\/[^/]+\/termin\//);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "Heute" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Stunden je Klasse" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Anzeigen", exact: true })).toHaveCount(0);
  });

  test("verwaltet Kategorien: anlegen, umbenennen, löschen mit Ersatz", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/kategorien");
    await page.getByLabel("Name", { exact: true }).last().fill("E2E Wirtschaft");
    await page.getByRole("button", { name: "Kategorie anlegen" }).click();
    await expect(page.getByText("Kategorie „E2E Wirtschaft“ angelegt.")).toBeVisible();
    // erscheint im Modulfilter
    await page.goto("/module");
    await expect(page.getByRole("button", { name: "E2E Wirtschaft" })).toBeVisible();
    // ein Modul hineinlegen, dann umbenennen
    await page.getByRole("link", { name: "Schulchor" }).click();
    await page.getByRole("link", { name: "Bearbeiten" }).click();
    await page.getByLabel("Kategorie").selectOption({ label: "E2E Wirtschaft" });
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("E2E Wirtschaft")).toBeVisible();
    await page.goto("/kategorien");
    // neue Kategorien stehen am Ende der Liste
    const row = page.getByRole("listitem").filter({ has: page.getByLabel("Name", { exact: true }) }).last();
    await expect(row.getByLabel("Name")).toHaveValue("E2E Wirtschaft");
    await row.getByLabel("Name").fill("E2E Wirtschaft & Recht");
    await row.getByRole("button", { name: "Speichern" }).click();
    await expect(row.getByText("Gespeichert.")).toBeVisible();
    // Löschen verlangt eine Ersatzkategorie für das Modul
    await row.getByRole("button", { name: "Löschen" }).click();
    await row.getByRole("button", { name: "Endgültig löschen" }).click();
    await expect(row.getByText("Bitte wählen, in welche Kategorie die Module wechseln.")).toBeVisible();
    await row.getByLabel(/Modul wechselt in/).selectOption({ label: "Kunst, Musik & Theater" });
    await row.getByRole("button", { name: "Endgültig löschen" }).click();
    await expect(page.getByRole("listitem").filter({ has: page.getByLabel("Name", { exact: true }) }).last().getByLabel("Name")).toHaveValue("Sonstiges");
    await page.goto("/module");
    await expect(page.getByRole("row", { name: /Schulchor/ }).getByText("Kunst, Musik & Theater")).toBeVisible();
  });

  test("trägt Schüler direkt auf ihrer Seite in Module ein und aus", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/benutzer?q=schueler@");
    await page.getByRole("link", { name: /Schüler, Sam/ }).click();
    await expect(page.getByRole("heading", { name: "In ein Modul eintragen" })).toBeVisible();
    const choir = await page.locator("option", { hasText: "Schulchor" }).getAttribute("value");
    await page.getByLabel("Modul", { exact: true }).selectOption(choir!);
    await page.getByRole("button", { name: "Eintragen", exact: true }).click();
    const row = page.getByRole("row", { name: /Schulchor/ });
    await expect(row).toBeVisible();
    // wieder austragen (zweiter Klick bestätigt), damit andere Tests unverändert laufen
    await row.getByRole("button", { name: "Austragen" }).click();
    await row.getByRole("button", { name: "Wirklich austragen?" }).click();
    await expect(row).toHaveCount(0);
  });

  test("legt ein Modul mit individuellen Terminen an und trägt einen Schüler ein", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/module/neu");
    await page.getByLabel("Titel").fill("E2E Kochkurs");
    await page.getByRole("checkbox", { name: "Lehrer, Thomas" }).check();
    await page.getByRole("button", { name: "116a", exact: true }).click();
    await page.getByRole("button", { name: "AULA", exact: true }).click();
    await page.getByRole("radio", { name: /Besondere Termine/ }).check();
    await page.getByLabel("Daten").fill("10.01.2027\n17.01.2027\n2027-01-31");
    await page.getByRole("button", { name: "Modul anlegen" }).click();
    await expect(page.getByText("Modul angelegt mit 3 Terminen.")).toBeVisible();
    await openEnrollForm(page);
    // Suche nach Name: bei genau einem Treffer ist er gleich ausgewählt
    await page.getByLabel("Schüler suchen").fill("schüler sam");
    await page.getByRole("button", { name: "Eintragen", exact: true }).click();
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
  test("sieht den laufenden Termin sofort als Live-Ansicht und erfasst die Anwesenheit dort", async ({ page }) => {
    await login(page, TEACHER);
    await expect(page.getByText("Läuft gerade")).toBeVisible();
    await expect(page.getByRole("heading", { name: "1. Anwesenheit kontrollieren" })).toBeVisible();
    await page.getByRole("button", { name: "Alle anwesend" }).first().click();
    await page.getByRole("button", { name: "Anwesenheit speichern" }).first().click();
    await expect(page.getByText(/Anwesenheit gespeichert: \d+ von \d+ anwesend/)).toBeVisible();
    // auf anderen Seiten erinnert ein Hinweis an den laufenden Termin
    await page.goto("/module/neu");
    await expect(page.getByRole("link", { name: /läuft gerade/ })).toBeVisible();
  });

  test("erfasst die Anwesenheit eines vergangenen Termins", async ({ page }) => {
    await login(page, TEACHER);
    await expect(page.getByText(/Anwesenheit eintragen/)).toBeVisible();
    await page.goto("/module");
    await page.getByRole("link", { name: "Fußball-AG", exact: true }).click();
    await page.getByRole("link", { name: "Erfassen" }).last().click();
    await page.getByRole("button", { name: "Alle anwesend" }).click();
    await page.getByRole("button", { name: "Anwesenheit speichern" }).click();
    // nach dem Speichern geht es ohne weiteren Klick zurück zur Übersicht, die Bestätigung bleibt sichtbar
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(/Anwesenheit gespeichert: \d+ von \d+ anwesend/)).toBeVisible();
  });

  test("sieht nur eigene Module, auch als 2. Lehrperson", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module");
    await expect(page.getByRole("link", { name: "Fußball-AG", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Erste Hilfe Grundkurs" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Schultheater" })).toHaveCount(0);
  });

  test("legt ein Modul an, ist selbst zuständig, setzt Anmeldezeitraum und trägt Schüler ein", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module/neu");
    // Die Lehrperson ist selbst immer dabei und wählt eine weitere dazu
    await expect(page.getByRole("checkbox", { name: "Lehrer, Thomas" })).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "Lehrer, Thomas" })).toBeChecked();
    await page.getByLabel("Titel").fill("E2E Schach");
    await page.getByRole("checkbox", { name: "Berger, Katharina" }).check();
    // Ort: WIFI, Raum freiwillig
    await page.getByRole("radio", { name: "WIFI" }).check();
    await page.getByRole("button", { name: "ba1", exact: true }).click();
    // Ganzes Semester (Standard): 2. Semester, jeden Montag, hier ausnahmsweise nur bis 22.3.
    await page.getByLabel("Semester", { exact: true }).selectOption("2");
    await page.getByRole("radio", { name: "Montag" }).click();
    await expect(page.getByTestId("plan-preview")).toContainText(/Termine jeden Montag, von Mo\., 22\.02\./);
    await page.getByLabel("Bis (optional)").fill("2027-03-22");
    await expect(page.getByTestId("plan-preview")).toContainText("4 Termine");
    await expect(page.getByTestId("plan-preview")).toContainText("22.03. (Osterferien)");
    // Vorschlag folgt dem ersten Termin: 2 Wochen davor bis zum Vortag
    await expect(page.getByLabel("Anmeldung ab")).toHaveValue("2027-02-08T00:00");
    await expect(page.getByLabel("Anmeldung bis")).toHaveValue("2027-02-21T23:59");
    await page.getByLabel("Anmeldung ab").fill("2027-02-01T08:00");
    await page.getByLabel("Anmeldung bis").fill("2027-02-20T18:00");
    await page.getByRole("radio", { name: "Eigene Uhrzeit (extern)" }).click();
    await page.getByLabel("Von", { exact: true }).fill("12:00");
    await page.getByLabel("Bis", { exact: true }).fill("14:15");
    await page.getByRole("button", { name: "Modul anlegen" }).click();
    // Lehrpersonen landen danach direkt in „Meine Module“
    await expect(page).toHaveURL(/\/module(\?|$)/);
    await expect(page.getByText("Modul angelegt mit 4 Terminen.")).toBeVisible();
    await page.getByRole("link", { name: "E2E Schach", exact: true }).click();
    await expect(page.getByText("12:00–14:15").first()).toBeVisible();
    await expect(page.getByText("Thomas Lehrer, Katharina Berger")).toBeVisible();
    await expect(page.getByText("WIFI – ba1").first()).toBeVisible();
    await expect(page.getByText("Anmeldung beginnt bald")).toBeVisible();
    await openEnrollForm(page);
    await page.getByLabel("Schüler", { exact: true }).selectOption({ index: 1 });
    await page.getByRole("button", { name: "Eintragen", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Teilnehmer (1)" })).toBeVisible();
  });
});

test.describe("Schüler", () => {
  test("sieht nur Module für die eigene Klassenstufe", async ({ browser, page }) => {
    // Admin legt ein Modul nur für die 5. Klasse an (Sam Schüler ist in der 4a)
    const admin = await browser.newPage();
    await login(admin, ADMIN);
    await admin.goto("/module/neu");
    await admin.getByLabel("Titel").fill("E2E Maturavorbereitung");
    await admin.getByRole("checkbox", { name: "Lehrer, Thomas" }).check();
    await admin.getByRole("button", { name: "102", exact: true }).click();
    await admin.getByRole("radio", { name: /Besondere Termine/ }).check();
    await admin.getByLabel("Daten").fill("01.02.2027");
    await admin.getByLabel("3. Klasse", { exact: true }).uncheck();
    await admin.getByLabel("4. Klasse", { exact: true }).uncheck();
    await expect(admin.getByText("Nur für die 5. Klasse.", { exact: true })).toBeVisible();
    await admin.getByRole("button", { name: "Modul anlegen" }).click();
    await expect(admin.getByText("nur 5. Klasse").first()).toBeVisible();
    const url = admin.url().replace(/\?.*$/, "");
    await admin.close();

    await login(page, STUDENT);
    await page.goto("/module");
    await expect(page.getByRole("link", { name: "Robotik" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "E2E Maturavorbereitung" })).toHaveCount(0);
    await page.goto(url);
    await expect(page.getByText("Dieses Modul gibt es nur für die 5. Klasse.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Anmelden" })).toHaveCount(0);
  });

  test("meldet sich verbindlich an; volle Module sind gesperrt @mobile", async ({ page, browser }) => {
    await login(page, STUDENT);
    await expect(page.getByText(/Besuchte Stunden im Schuljahr/)).toBeVisible();
    await page.goto("/module");
    const row = page.getByRole("row", { name: /Robotik/ });
    await row.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText(/noch 5 Minuten lang wieder abmelden/).first()).toBeVisible();
    // Versehen: direkt danach kann sich der Schüler noch selbst abmelden …
    await row.getByRole("button", { name: "Wieder abmelden" }).first().click();
    await expect(page.getByText("Du bist wieder abgemeldet.")).toBeVisible();
    await row.getByRole("button", { name: "Anmelden", exact: true }).first().click();
    await expect(row.getByRole("button", { name: "Wieder abmelden" }).first()).toBeVisible();
    // … auch auf der Modulseite, solange die 5 Minuten laufen
    await page.getByRole("link", { name: "Robotik und Programmieren" }).click();
    await expect(page.getByRole("heading", { name: /Robotik und Programmieren/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Robotik/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Wieder abmelden" })).toBeVisible();
    await expect(page.getByText(/Versehentlich angemeldet\? Noch \d:\d\d Min\. möglich/)).toBeVisible();
    // Austragen kann nur der Klassenvorstand (bzw. Lehrperson); danach ist Sam wieder ohne Robotik
    const kv = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await login(kv, TEACHER);
    await kv.goto("/klasse");
    await kv.getByRole("link", { name: "Schüler, Sam" }).first().click();
    const robotik = kv.getByRole("row", { name: /Robotik/ });
    await robotik.getByRole("button", { name: "Austragen" }).click();
    await robotik.getByRole("button", { name: "Wirklich austragen?" }).click();
    await expect(kv.getByRole("row", { name: /Robotik/ })).toHaveCount(0);
    await kv.close();
    await page.goto("/module");
    await expect(page.getByRole("row", { name: /Schultheater/ }).getByRole("button", { name: "Anmelden" })).toBeDisabled();
    // Schulchor überschneidet sich mit der gebuchten Fußball-AG → keine Selbstanmeldung
    await expect(page.getByRole("row", { name: /Schulchor/ }).getByText("Zeitüberschneidung").filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("row", { name: /Schulchor/ }).getByRole("button", { name: "Anmelden" })).toHaveCount(0);
  });

  test("das Anmeldelimit sperrt zu viele gleichzeitige Module", async ({ page }) => {
    // Administration senkt das Limit auf 1 gleichzeitiges Modul
    const setLimit = async (n: number) => {
      await login(page, ADMIN);
      await page.goto("/schuljahre");
      await page.getByRole("link", { name: "Demo-Schuljahr" }).first().click();
      await page.getByLabel("Höchstens gleichzeitig gebuchte Module").fill(String(n));
      await page.getByRole("button", { name: "Speichern", exact: true }).click();
      await expect(page.getByText("Gespeichert.")).toBeVisible();
    };
    await setLimit(1);
    try {
      await login(page, STUDENT);
      await page.goto("/module");
      await expect(page.getByRole("row", { name: /Robotik/ }).getByText("Limit erreicht").filter({ visible: true })).toBeVisible();
      await expect(page.getByRole("row", { name: /Robotik/ }).getByRole("button", { name: "Anmelden" })).toHaveCount(0);
    } finally {
      await setLimit(4);
    }
  });

  test("lädt das Zertifikat eines erfolgreichen Moduls", async ({ page }) => {
    await login(page, GRADUATE);
    await page.goto("/dashboard");
    const link = page.getByRole("link", { name: "Zertifikat", exact: true }).first();
    await expect(link).toBeVisible();
    const res = await page.request.get((await link.getAttribute("href"))!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
  });
});

test.describe("Modulwahl: Suche und Filter", () => {
  test("filtert nach Nachhilfe, Lehrkraft, Dauer und Freitext @mobile", async ({ page }) => {
    await login(page, STUDENT);
    await page.goto("/module");
    await page.getByRole("button", { name: "Nachhilfe", exact: true }).click();
    await expect(page).toHaveURL(/kategorie=NACHHILFE/);
    for (const fach of ["Mathematik", "Deutsch", "Englisch"])
      await expect(page.getByRole("link", { name: `Nachhilfe ${fach}`, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Fußball-AG", exact: true })).toHaveCount(0);
    await page.getByLabel("Lehrkraft").selectOption({ label: "Sabine Winkler" });
    await expect(page.getByRole("link", { name: "Nachhilfe Mathematik", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Nachhilfe Deutsch", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Filter zurücksetzen" }).click();
    await page.getByLabel("Module durchsuchen").fill("rotes kreuz");
    await expect(page.getByRole("link", { name: "Erste-Hilfe-Kurs (16 h)" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Nachhilfe Deutsch", exact: true })).toHaveCount(0);
    await page.getByLabel("Module durchsuchen").fill("gibt es nicht");
    await expect(page.getByText("Kein Modul gefunden")).toBeVisible();
  });

  test("Dauer und Datum über die Adresse", async ({ page }) => {
    await login(page, STUDENT);
    await page.goto("/module?dauer=jahr");
    await expect(page.getByRole("link", { name: "Fußball-AG", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Nachhilfe Mathematik", exact: true })).toHaveCount(0);
    await page.goto("/module?datum=1999-01-01");
    await expect(page.getByText("Kein Modul gefunden")).toBeVisible();
  });
});

test.describe("Zertifikate & Kurzbestätigung", () => {
  test("listet Nachweise passend zu den besuchten Modulen und liefert PDFs @mobile", async ({ page }) => {
    await login(page, STUDENT);
    await page.getByRole("link", { name: /Zertifikate/ }).filter({ visible: true }).first().click();
    await expect(page.getByRole("heading", { name: "Zertifikate & Kurzbestätigung" })).toBeVisible();
    // Vorjahr: Erste-Hilfe-Kurs und Nachhilfe Mathematik abgeschlossen (≥ 80 %)
    await expect(page.getByText("Zertifikat: Erste-Hilfe-Kurs (16 h)")).toBeVisible();
    await expect(page.getByText("Teilnahmebestätigung: Erste-Hilfe-Kurs (16 h)")).toBeVisible();
    await expect(page.getByText("Zertifikat: Nachhilfe Mathematik")).toBeVisible();
    // Laufendes Schuljahr: Kurzbestätigungen für Fußball-AG und Nachhilfe Englisch, aber kein Zertifikat
    await expect(page.getByText("Teilnahmebestätigung: Nachhilfe Englisch")).toBeVisible();
    await expect(page.getByText("Zertifikat: Nachhilfe Englisch")).toHaveCount(0);
    await expect(page.getByText("Stundenbestätigung Schuljahr Demo-Schuljahr")).toBeVisible();
    // Module, die Sam nie besucht hat, tauchen nicht auf
    await expect(page.getByText(/Erste Hilfe Grundkurs/)).toHaveCount(0);

    for (const name of ["Zertifikat: Erste-Hilfe-Kurs (16 h) ansehen", "Teilnahmebestätigung: Nachhilfe Englisch herunterladen", "Stundenbestätigung Schuljahr Demo-Schuljahr ansehen"]) {
      const href = await page.getByRole("link", { name }).getAttribute("href");
      const res = await page.request.get(href!);
      expect(res.status(), name).toBe(200);
      expect(res.headers()["content-type"]).toBe("application/pdf");
      expect(res.headers()["content-disposition"]).toMatch(name.endsWith("ansehen") ? /^inline/ : /^attachment/);
    }
  });

  test("fremde Kurzbestätigung gibt es nicht", async ({ page }) => {
    await login(page, GRADUATE);
    const res = await page.request.get("/api/bestaetigung?modul=seed-module-vj-eh-kurs");
    expect(res.status()).toBe(404);
  });
});

test.describe("Klassen", () => {
  test("Administration sieht Stunden zuerst je Klasse", async ({ page }) => {
    await login(page, ADMIN);
    await expect(page.getByLabel("Klasse", { exact: true })).toHaveValue(/^\/dashboard\?#stunden$/);
    await expect(page.getByLabel("Klasse", { exact: true })).toBeVisible();
    await page.getByRole("row", { name: /^3b/ }).getByRole("link", { name: "3b" }).click();
    await expect(page).toHaveURL(/klasse=3b/);
    await expect(page.getByRole("columnheader", { name: "Anwesenheit" })).toBeVisible();
    // Klasse über das Dropdown wechseln
    const option = await page.locator("#klasse option", { hasText: /^3a / }).getAttribute("value");
    await page.getByLabel("Klasse", { exact: true }).selectOption(option!);
    await expect(page).toHaveURL(/klasse=3a/);
  });

  test("Lehrperson trägt eine ganze Klasse ein", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module/seed-module-nh-mathe");
    await openEnrollForm(page);
    await page.getByLabel("Klasse", { exact: true }).selectOption({ value: "3a" });
    await page.getByRole("button", { name: "Klasse eintragen" }).click();
    await expect(page.getByText(/Klasse 3a eingetragen/)).toBeVisible();
    await expect(page.getByRole("cell", { name: /^Klasse 3a · \d+/ })).toBeVisible();
  });
});


test.describe("Klassenvorstand", () => {
  test("sieht die eigene Klasse, trägt ein und setzt ein Passwort; fremde Klassen sind gesperrt", async ({ page }) => {
    await login(page, TEACHER);
    await page.getByRole("link", { name: /Meine Klasse|Klasse/ }).first().click();
    await expect(page).toHaveURL(/\/klasse/);
    await expect(page.getByRole("heading", { name: "Klasse 4a" })).toBeVisible();
    // Nur Schüler der 4a
    await expect(page.getByRole("link", { name: "Schüler, Sam" })).toBeVisible();
    const csv = await page.request.get("/api/export/stunden?klasse=4a");
    expect(csv.status()).toBe(200);
    expect(await csv.text()).not.toMatch(/;3b;/);
    expect((await page.request.get("/api/export/stunden?klasse=3b")).status()).toBe(403);
    expect((await page.request.get("/api/export/stunden")).status()).toBe(403);

    await page.getByRole("link", { name: "Schüler, Sam" }).click();
    await expect(page.getByRole("heading", { name: "Sam Schüler" })).toBeVisible();
    await page.getByLabel("Neues Passwort").fill("ChoiceFTM-Demo1");
    await page.getByRole("button", { name: "Passwort setzen" }).click();
    await expect(page.getByText(/Neues Passwort für Sam gilt ab sofort/)).toBeVisible();
    // Eintragen und wieder austragen (andere Tests erwarten Sam ohne dieses Modul)
    const theater = await page.locator("select[name=moduleId] option", { hasText: "Schultheater" }).getAttribute("value");
    await page.getByLabel("Modul", { exact: true }).selectOption(theater!);
    await page.getByRole("button", { name: "Eintragen" }).click();
    // Volles Modul: Klassenvorstand darf trotzdem, mit Hinweis
    await expect(page.getByText(/ist in „Schultheater“ eingetragen\. Achtung/)).toBeVisible();
    const row = page.getByRole("row", { name: /Schultheater/ });
    await row.getByRole("button", { name: "Austragen" }).click();
    await row.getByRole("button", { name: "Wirklich austragen?" }).click();
    await expect(page.getByRole("row", { name: /Schultheater/ })).toHaveCount(0);

    // Schüler einer anderen Klasse (3b) gibt es für den Klassenvorstand nicht
    await page.goto("/klasse/seed-student-1");
    await expect(page.getByText(/nicht gefunden|404/i).first()).toBeVisible();
  });

  test("Lehrperson ohne Klasse hat keinen Reiter, Administration legt Klassenvorstände fest", async ({ page }) => {
    await login(page, "k.berger@choiceftm.local");
    await page.goto("/klasse");
    await expect(page).toHaveURL(/\/dashboard/);
    await login(page, ADMIN);
    await page.goto("/schuljahre/seed-year");
    await expect(page.getByRole("heading", { name: "Klassenvorstände" })).toBeVisible();
    await expect(page.getByLabel("Klassenvorstand 4a")).toHaveValue("seed-teacher");
  });
});

test.describe("Verbesserungen Dezember", () => {
  test("Credits sind ohne Anmeldung erreichbar, Datenschutz und Impressum gibt es nicht mehr", async ({ page }) => {
    await page.goto("/ueber");
    await expect(page).toHaveURL(/\/ueber/);
    await expect(page.getByRole("heading", { name: "ChoiceFTM", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Datenschutz" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Impressum" })).toHaveCount(0);
    await expect(page.getByText("Sedat Sallamacı").first()).toBeVisible();
    await page.goto("/login");
    await expect(page.getByText("Robin Altersberger · Joshua Matt", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: "Passwort vergessen?" })).toBeVisible();
  });

  test("Tools rechts klappen beim Heranfahren auf", async ({ page, isMobile }) => {
    test.skip(isMobile, "nur Desktop");
    await login(page, ADMIN);
    const tools = page.getByRole("dialog", { name: "Tools" });
    await expect(tools).toBeHidden();
    await page.getByRole("button", { name: "Tools öffnen" }).hover();
    await expect(tools).toBeVisible();
    await expect(tools.getByRole("link")).toHaveCount(0);
    // Maus weg vom Rand: das Menü zieht sich wieder zurück
    await page.mouse.move(300, 300);
    await expect(tools).toBeHidden();
  });

  test("Termine mit erfasster Anwesenheit lassen sich nicht löschen", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module/seed-module-fussball/bearbeiten");
    await expect(page.getByText(/kann es nicht mehr gelöscht werden/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Modul löschen/ })).toHaveCount(0);
  });

  test("Abmelden auf allen Geräten", async ({ browser }) => {
    const a = await browser.newContext();
    const b = await browser.newContext();
    const pa = await a.newPage();
    const pb = await b.newPage();
    await login(pa, GRADUATE);
    await login(pb, GRADUATE);
    await pa.goto("/profil");
    await pa.getByRole("button", { name: "Überall abmelden" }).click();
    await expect(pa).toHaveURL(/abgemeldet=1/);
    await pb.goto("/profil");
    await expect(pb).toHaveURL(/\/login/);
    // wieder anmelden, damit spätere Tests das Konto normal nutzen können
    await login(pa, GRADUATE);
    await a.close();
    await b.close();
  });
});

test.describe("Tools am rechten Rand", () => {
  test("Admin wechselt die Ansicht und stellt die Demo-Uhr", async ({ page }) => {
    await login(page, ADMIN);
    const panel = page.getByRole("dialog", { name: "Tools" });
    await page.getByRole("button", { name: "Tools öffnen" }).click();
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Schüler" }).click();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/Andrea/);
    await panel.getByRole("button", { name: /Schuljahresende/ }).click();
    await expect(panel.getByText(/^\+\d+ T/)).toBeVisible();
    await panel.getByRole("button", { name: "Zurück zur Echtzeit" }).click();
    await expect(panel.getByText("Echtzeit", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Admin" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  });

  test("Vorspulen der Demo-Uhr simuliert die Anwesenheit, nur mit Demo-Uhr sichtbar", async ({ page }) => {
    const recorded = async () => {
      await page.goto("/module");
      await page.getByRole("link", { name: "Robotik und Programmieren" }).first().click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Robotik/);
      return page.getByText(/\d+ von \d+ anwesend/).filter({ visible: true }).count();
    };
    await login(page, ADMIN);
    const before = await recorded();
    await page.getByRole("button", { name: "Tools öffnen" }).click();
    const panel = page.getByRole("dialog", { name: "Tools" });
    await panel.getByRole("button", { name: /Schuljahresende/ }).click();
    await expect(panel.getByText(/^\+\d+ T/)).toBeVisible();
    await expect.poll(recorded).toBeGreaterThan(before + 5);

    // Lehrer ohne Demo-Uhr sieht nur echt erfasste Anwesenheit.
    await login(page, TEACHER);
    expect(await recorded()).toBe(before);

    // Zurück zur Echtzeit entfernt die simulierte Anwesenheit wieder.
    await login(page, ADMIN);
    await page.getByRole("button", { name: "Tools öffnen" }).click();
    await panel.getByRole("button", { name: /Schuljahresende/ }).click();
    await expect(panel.getByText(/^\+\d+ T/)).toBeVisible();
    await panel.getByRole("button", { name: "Zurück zur Echtzeit" }).click();
    await expect(panel.getByText("Echtzeit", { exact: true })).toBeVisible();
    expect(await recorded()).toBe(before);
  });

  test("sind für andere Rollen nicht vorhanden", async ({ page }) => {
    await login(page, TEACHER);
    await expect(page.getByRole("button", { name: "Tools öffnen" })).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Tools" })).toHaveCount(0);
  });
});

test.describe("Gastzugang per QR-Code", () => {
  test("Zuschauer testen live in der Testschule, echte Daten bleiben getrennt", async ({ page, browser }) => {
    await login(page, ADMIN);
    await page.getByRole("button", { name: "Tools öffnen" }).click();
    await page.getByRole("dialog", { name: "Tools" }).getByRole("button", { name: /QR-Code zum Ausprobieren/ }).click();
    const qr = page.getByRole("dialog", { name: "QR-Code zum Ausprobieren" });
    await expect(qr.getByText(/Offen bis/)).toBeVisible({ timeout: 30_000 });
    await expect(qr.getByRole("img", { name: /QR-Code für .*\/gast/ })).toBeVisible();

    // Schüler am Handy: ohne Anmeldung, meldet sich zum laufenden Modul an
    const phone = await browser.newContext();
    const s = await phone.newPage();
    await s.goto("/gast");
    await s.getByRole("button", { name: /Als Schüler\/in/ }).click();
    await expect(s).toHaveURL(/\/dashboard/);
    await expect(s.getByText("Gastzugang", { exact: true })).toBeVisible();
    await s.goto("/module");
    await s.getByRole("link", { name: "Robotik & Programmieren" }).first().click();
    await s.getByRole("button", { name: "Anmelden" }).first().click();
    await expect(s.getByText(/angemeldet/).first()).toBeVisible();
    // Löschen und Passwort sind im Gastzugang gesperrt, Verwaltung sowieso
    await s.goto("/benutzer");
    await expect(s).toHaveURL(/\/dashboard/);

    // Lehrperson sieht den Gast im laufenden Termin
    const t = await (await browser.newContext()).newPage();
    await t.goto("/gast");
    await t.getByRole("button", { name: /Als Lehrperson/ }).click();
    await expect(t.getByText("Robotik & Programmieren").first()).toBeVisible();
    await expect(t.getByText(/Schüler \d+, Test/).first()).toBeVisible();

    // Die echte Datenbank kennt die Testschule nicht
    await page.keyboard.press("Escape");
    await page.goto("/module");
    await expect(page.getByText("Robotik & Programmieren")).toHaveCount(0);

    // Gastzugang beenden
    await s.getByRole("button", { name: "Beenden" }).click();
    await expect(s).toHaveURL(/\/gast\?beendet=1/);
    await phone.close();
  });
});

test.describe("Einführung beim ersten Login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("Schüler muss die Einführung beim ersten Mal durchklicken; danach ist sie freiwillig", async ({ page }) => {
    await login(page, STUDENT);
    const bubble = page.getByTestId("tour-bubble");
    const tour = page.getByTestId("demo-tour");
    await expect(bubble).toContainText("Willkommen bei ChoiceFTM");
    // Pflicht: kein Überspringen, kein Kreuz, Esc und Neuladen helfen nicht
    await expect(page.getByRole("button", { name: /Überspringen|Schließen/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Einführung schließen" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(tour).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("tour-bubble")).toContainText("Willkommen bei ChoiceFTM");
    await bubble.getByRole("button", { name: "Los geht’s" }).click();
    await bubble.getByRole("button", { name: "Weiter" }).click();
    // Klick neben das markierte Feld bewirkt nichts
    await page.mouse.click(5, 400);
    await expect(bubble).toContainText("Module wählen");
    await tour.locator('[data-tour="nav-modules"]:visible').click();
    await tour.locator('[data-tour="cat-SPORT"]').click();
    await tour.locator('[data-tour="module-klettern"]').click();
    await bubble.getByRole("button", { name: "Weiter" }).click();
    await tour.locator('[data-tour="enroll"]').click();
    await expect(tour.getByText(/Du bist verbindlich angemeldet/)).toBeVisible();
    await tour.locator('[data-tour="nav-dash"]:visible').click();
    await expect(tour.locator('[data-tour="my-modules"]')).toContainText("Klettern & Bouldern");
    await bubble.getByRole("button", { name: "Weiter" }).click();
    await tour.locator('[data-tour="nav-zert"]:visible').click();
    await tour.locator('[data-tour="cert-view"]').click();
    await expect(tour.locator('[data-tour="cert-preview"]')).toContainText("Zertifikat");
    await bubble.getByRole("button", { name: "Weiter" }).click();
    await expect(bubble).toContainText("Alles klar!");
    await expect(bubble.getByRole("button", { name: "Schließen" })).toHaveCount(0);
    await bubble.getByRole("button", { name: "Module wählen" }).click();
    await expect(tour).toHaveCount(0);
    await expect(page).toHaveURL(/\/module/);

    // Nichts gespeichert: echtes Modul "Klettern" gibt es nicht, und die Einführung kommt nicht wieder von selbst,
    // auch nicht in einem anderen Browser (am Konto gespeichert).
    await page.goto("/dashboard");
    await expect(page.getByText(/^Hallo /)).toBeVisible();
    await expect(page.getByText("Klettern & Bouldern")).toHaveCount(0);
    await expect(page.getByTestId("demo-tour")).toHaveCount(0);
    await page.evaluate(() => localStorage.clear());
    await login(page, STUDENT);
    await expect(page.getByText(/^Hallo /)).toBeVisible();
    await expect(page.getByTestId("demo-tour")).toHaveCount(0);

    // Über das Fragezeichen: freiwillig, mit Überspringen und Esc
    await page.getByRole("button", { name: "Kurze Einführung anzeigen" }).click();
    await expect(page.getByTestId("tour-bubble")).toContainText("Willkommen bei ChoiceFTM");
    await expect(page.getByTestId("tour-bubble").getByRole("button", { name: "Überspringen" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("demo-tour")).toHaveCount(0);
  });

  test("Lehrpersonen tragen in der Einführung die Anwesenheit ein", async ({ page }) => {
    await login(page, TEACHER);
    const bubble = page.getByTestId("tour-bubble");
    const tour = page.getByTestId("demo-tour");
    await bubble.getByRole("button", { name: "Los geht’s" }).click();
    await bubble.getByRole("button", { name: "Weiter" }).click();
    await tour.locator('[data-tour="present-first"]').click();
    await tour.locator('[data-tour="all-present"]').click();
    await tour.locator('[data-tour="save-attendance"]').click();
    await expect(tour.getByText(/Gespeichert: 6 anwesend/)).toBeVisible();
    await expect(bubble).toContainText("Überblick");
  });
});

test.describe("Klassen 3. bis 5. mit Historie", () => {
  test("Schüler sieht alle Schuljahre mit Klasse, Administration den Schuljahreswechsel", async ({ page }) => {
    await login(page, STUDENT);
    await page.goto("/dashboard");
    await expect(page.getByText("Meine Schuljahre")).toBeVisible();
    await expect(page.getByText(/3\. Klasse · 3a · Jahrgang \d\d/)).toBeVisible();
    await expect(page.getByText(/4\. Klasse · 4a · Jahrgang \d\d/)).toBeVisible();

    await login(page, ADMIN);
    await page.goto("/benutzer/seed-student-0");
    await expect(page.getByText(/3\. Klasse · 3a · Jahrgang/)).toBeVisible();
    await page.goto("/schuljahre/seed-year");
    await expect(page.getByRole("heading", { name: "Schuljahreswechsel" })).toBeVisible();
    await expect(page.getByText(/Alle Schüler sind für Demo-Schuljahr eingeteilt/)).toBeVisible();
    // Nur 3. bis 5. Jahrgang erlaubt
    await page.getByLabel("Klassen", { exact: true }).fill("1aWF\n3aWF");
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.getByText(/Nicht erlaubt: 1aWF/)).toBeVisible();
  });
});

test.describe("Klassen einteilen", () => {
  test("Administration teilt Schüler einer Klasse zu und wieder zurück", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/schuljahre/seed-year");
    await page.getByRole("link", { name: "3c", exact: true }).click();
    await expect(page.getByRole("heading", { name: /Klasse 3c · Jahrgang/ })).toBeVisible();
    await page.getByLabel("Schüler suchen").fill("Bauer, Emma");
    await page.getByLabel("Bauer, Emma").check();
    await page.getByRole("button", { name: "1 in die 3c einteilen" }).click();
    await expect(page.getByRole("link", { name: "Bauer, Emma" })).toBeVisible();
    // zurück in die 3b
    await page.goto("/schuljahre/seed-year/klasse/3b");
    await page.getByLabel("Schüler suchen").fill("Bauer, Emma");
    await page.getByLabel("Bauer, Emma").check();
    await page.getByRole("button", { name: "1 in die 3b einteilen" }).click();
    await expect(page.getByRole("link", { name: "Bauer, Emma" })).toBeVisible();
  });
});

test.describe("Wann sind die Module?", () => {
  test("Schüler sieht seine Module je Wochentag nach Schulstunden; kein Stundenplan-Reiter", async ({ page }) => {
    await login(page, STUDENT);
    await expect(page.getByRole("link", { name: "Stundenplan" })).toHaveCount(0);
    const week = page.getByTestId("meine-woche");
    await expect(week.getByRole("heading", { name: "Wann sind meine Module?" })).toBeVisible();
    await expect(week.getByRole("link", { name: /Fußball-AG/ }).first()).toBeVisible();
    expect((await page.request.get("/stundenplan")).status()).toBe(404);
  });
});

test.describe("Schulstunden", () => {
  test("Lehrperson legt ein Modul nach Schulstunden an und ergänzt einen externen Termin", async ({ page }) => {
    await login(page, TEACHER);
    await page.goto("/module/neu");
    const title = `Schulstunden-Test ${Date.now()}`;
    await page.getByLabel("Titel").fill(title);
    // Jeden Freitag im 2. Semester: Ferien und Feiertage fallen automatisch weg
    await page.getByLabel("Semester", { exact: true }).selectOption("2");
    await page.getByRole("radio", { name: "Freitag" }).click();
    await expect(page.getByTestId("plan-preview")).toContainText("Hl. Josef");
    await expect(page.getByTestId("plan-preview")).toContainText("Osterferien");
    await page.getByLabel("Bis (optional)").fill("2027-03-12");
    await page.getByRole("radio", { name: "Soziales" }).check();
    // Ohne Raum geht es in der HTL Dornbirn nicht
    await page.getByRole("button", { name: "Modul anlegen" }).click();
    await expect(page.getByText("Bitte mindestens einen Raum der HTL Dornbirn wählen.")).toBeVisible();
    await page.getByRole("button", { name: "102", exact: true }).click();
    // Vorgabe: 3. bis 7. Stunde
    await page.getByLabel("Von", { exact: true }).selectOption({ label: "4. Stunde (10:40)" });
    await page.getByLabel("Bis", { exact: true }).selectOption({ label: "8. Stunde (bis 14:50)" });
    await expect(page.getByText("4.–8. Stunde: 10:40 bis 14:50 Uhr, 5 Einheiten à 50 Minuten.")).toBeVisible();
    await page.getByRole("button", { name: "Modul anlegen" }).click();
    await expect(page.getByText("Modul angelegt mit 3 Terminen.")).toBeVisible();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByText("10:40–14:50").first()).toBeVisible();
    await expect(page.getByText(/^Soziales \(1 Einheit pro Woche\)$/)).toBeVisible();
    // Auf einen Blick: Wochentag und Schulstunden
    const when = page.getByTestId("module-when");
    await expect(when.getByText("Jeden Freitag")).toBeVisible();
    await expect(when.getByText(/4\.–8\. Stunde · 10:40–14:50/)).toBeVisible();
    await expect(when.getByText(/Nächster Termin:/)).toBeVisible();
    // Zusätzlicher Termin extern mit eigener Uhrzeit
    await page.getByText("+ Termin hinzufügen").click();
    await page.getByLabel("Datum").fill("2027-04-02");
    await page.getByRole("radio", { name: "Eigene Uhrzeit (extern)" }).click();
    await expect(page.getByLabel("Von", { exact: true })).toHaveValue("10:40");
    await page.getByLabel("Bis", { exact: true }).fill("16:00");
    await page.getByRole("button", { name: "Termin hinzufügen" }).click();
    await expect(page.getByText("10:40–16:00").first()).toBeVisible();
  });
});
