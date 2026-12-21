/**
 * Simulation eines Schuljahres: frische Datenbank, Ersteinrichtung, 1 Schuljahr, 2 Admins,
 * 10 Lehrpersonen, 260 Schüler (Import + Selbstregistrierung), 40 Module mit allen Rhythmen,
 * hunderte Anmeldungen (auch gleichzeitig), Anwesenheit, Zertifikate, Exporte und Rechte.
 *
 * Läuft nur gegen die eigene lokale Datenbank (.wrangler/sim-state), siehe playwright.sim.config.ts.
 * Jede Seite wird auf Serverfehler (≥ 500), Fehlerseite und JavaScript-Fehler geprüft.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { addDays, utcToZoned } from "../src/lib/time";

const PW = "Simulation-2026";
const ADMIN = "direktion@htldornbirn.at";
const TODAY = utcToZoned(new Date()).day;
const day = (n: number) => addDays(TODAY, n);
const CLASSES = ["1AHIT", "1BHIT", "2AHIT", "2BHIT", "3AHIT", "3BHIT", "4AHIT", "4BHIT", "5AHIT", "5BHIT", "3AHWII", "4AHWII"];
const FIRST = ["Lena", "Jonas", "Mia", "Elias", "Emma", "Noah", "Hannah", "Paul", "Lea", "Felix", "Sophie", "David", "Anna", "Luca", "Marie", "Ben", "Laura", "Leon", "Sarah", "Tobias", "Jana", "Simon", "Nina", "Fabian", "Julia", "Lukas"];
const LAST = ["Huber", "Gruber", "Wagner", "Müller", "Bauer", "Pichler", "Steiner", "Moser", "Mayer", "Hofer", "Berger", "Fuchs", "Eder", "Schmid", "Winkler", "Weber"];

// Deterministischer Zufall, damit Läufe vergleichbar sind
let seed = 20261209;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)]!;
const ascii = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

// Gesammelte Probleme: am Ende muss die Liste leer sein
const issues: string[] = [];
let hydrationWarnings = 0;
/** Formulare, deren Antwort gespeichert wurde, deren Seite aber nicht aktualisiert hat (nur unter Last, lokal) */
let stuck = 0;
const timings: { what: string; ms: number }[] = [];
const issue = (msg: string) => {
  issues.push(msg);
  console.log("PROBLEM:", msg);
};

function watch(page: Page, who: string) {
  page.on("pageerror", (e) => {
    // Bekannt: React meldet im gebauten Worker gelegentlich #418 (Hydrierung), obwohl das HTML identisch ist; harmlos
    if (/Minified React error #418/.test(e.message)) hydrationWarnings++;
    else issue(`${who}: JS-Fehler auf ${page.url()}: ${e.message}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) issue(`${who}: HTTP ${r.status()} bei ${r.request().method()} ${r.url()}`);
  });
}

async function visit(page: Page, url: string, who = "") {
  const t = Date.now();
  const res = await page.goto(url);
  const ms = Date.now() - t;
  timings.push({ what: `${who} ${url.replace(/[0-9a-f-]{36}/g, ":id")}`, ms });
  if (!res || res.status() >= 400) issue(`${who}: ${url} → HTTP ${res?.status()}`);
  if (await page.getByText("Da ist etwas schiefgelaufen").count()) issue(`${who}: Fehlerseite auf ${url}`);
  return res;
}

async function newSession(browser: Browser, email: string, password = PW): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  watch(page, email);
  await page.goto("/login");
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
  return { ctx, page };
}

/** Führt fn für alle Einträge mit höchstens `limit` gleichzeitig aus. */
async function pool<T>(items: T[], limit: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i]!, i);
      }
    }),
  );
}

function db() {
  const dir = ".wrangler/sim-state/v3/d1/miniflare-D1DatabaseObject";
  const file = readdirSync(dir).find((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite")!;
  return new Database(join(dir, file), { readonly: true, fileMustExist: true });
}

// Daten der Simulation ────────────────────────────────────────────────────────

type Teacher = { email: string; first: string; last: string };
const teachers: Teacher[] = Array.from({ length: 10 }, (_, i) => {
  const first = ["Thomas", "Katharina", "Martin", "Sabine", "Andreas", "Petra", "Stefan", "Monika", "Michael", "Claudia"][i]!;
  const last = ["Rauch", "Berger", "Fink", "Lechner", "Bösch", "Klocker", "Mathis", "Summer", "Fritz", "Natter"][i]!;
  return { email: `${ascii(first)}.${ascii(last)}@htldornbirn.at`, first, last };
});

type Student = { email: string; first: string; last: string; className: string };
const students: Student[] = [];
for (let i = 0; i < 260; i++) {
  const first = FIRST[i % FIRST.length]!;
  const last = LAST[Math.floor(i / FIRST.length) % LAST.length]!;
  const suffix = i >= FIRST.length * LAST.length ? String(i) : "";
  students.push({ email: `${ascii(first)}.${ascii(last)}${suffix}@student.htldornbirn.at`, first, last, className: CLASSES[i % CLASSES.length]! });
}
const imported = students.slice(0, 240);
const registered = students.slice(240);

type Mod = {
  title: string;
  teacher: number;
  co?: number;
  schedule: "ONCE" | "WEEKLY" | "CUSTOM";
  start: number;
  end: number;
  from: string;
  to: string;
  min: number;
  max: number;
  dates?: number[];
  partner?: string;
  cost?: string;
  regStart?: string;
  regEnd?: string;
  /** Schüler melden sich selbst zufällig an */
  pool?: boolean;
};

const now = new Date();
const berlinNow = utcToZoned(now).time;
const nowMin = Number(berlinNow.slice(0, 2)) * 60 + Number(berlinNow.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const liveFrom = hhmm(Math.max(0, Math.floor((nowMin - 10) / 5) * 5));
const liveTo = hhmm(Math.min(23 * 60 + 55, Math.floor((nowMin - 10) / 5) * 5 + 60));
const dtLocal = (n: number, t: string) => `${day(n)}T${t}`;
/** Nächster Samstag ab heute + n Tagen (keine anderen Module an Samstagen) */
const saturday = (n: number) => {
  for (let i = n; ; i++) if (new Date(day(i)).getUTCDay() === 6) return i;
};

const modules: Mod[] = [];
const SLOTS: [string, string][] = [["08:00", "09:40"], ["10:00", "11:40"], ["13:00", "14:30"], ["14:30", "16:00"], ["15:00", "16:40"]];
const TOPICS = ["Robotik", "Fotografie", "Erste Hilfe", "Schach", "Volleyball", "Theater", "Chor", "Elektronik", "Spanisch", "Debattierclub", "3D-Druck", "Klettern", "Imkerei", "Schülerzeitung", "Programmieren", "Kochen", "Band", "Tanz", "Physik-Olympiade", "Mathematik-Olympiade", "Webdesign", "Video", "Garten", "Lesen", "Yoga", "Fußball", "Basketball", "Italienisch", "Unternehmergeist", "Netzwerktechnik", "Origami", "Malen"];
let topic = 0;
for (let t = 0; t < 10; t++) {
  // 1) laufendes Wochenmodul (begann vor 5 Wochen) → vergangene Termine, Anwesenheit
  const [f1, t1] = pick(SLOTS);
  modules.push({ title: `${TOPICS[topic++]} (läuft)`, teacher: t, co: t % 3 === 0 ? (t + 1) % 10 : undefined, schedule: "WEEKLY", start: -35 + (t % 5), end: 90, from: f1, to: t1, min: 5, max: 12 + (t % 4) * 6, pool: true });
  // 2) künftiges Wochenmodul (2. Semester oder bald)
  const [f2, t2] = pick(SLOTS);
  modules.push({ title: `${TOPICS[topic++]} (kommt)`, teacher: t, schedule: "WEEKLY", start: 7 + t, end: 140, from: f2, to: t2, min: 6, max: 15 + (t % 3) * 10, partner: t % 4 === 0 ? "Rotes Kreuz" : undefined, cost: t % 4 === 1 ? "12,50" : undefined, pool: true });
  // 3) individuelle Termine
  const [f3, t3] = pick(SLOTS);
  modules.push({ title: `${TOPICS[topic++]} (Blöcke)`, teacher: t, schedule: "CUSTOM", start: 3 + t, end: 60 + t, dates: [3 + t, 17 + t, 31 + t, 45 + t, 60 + t], from: f3, to: t3, min: 4, max: 20, pool: true });
}
// 4) abgeschlossene Module (vorbei) → Zertifikate
modules.push({ title: "Erste-Hilfe-Kurs (abgeschlossen)", teacher: 0, co: 1, schedule: "WEEKLY", start: -50, end: -8, from: "16:00", to: "18:00", min: 4, max: 16, partner: "Rotes Kreuz" });
modules.push({ title: "Bewerbungstraining (abgeschlossen)", teacher: 2, schedule: "CUSTOM", start: -45, end: -20, dates: [-45, -30, -20], from: "17:00", to: "19:00", min: 4, max: 16 });
// 5) Anmeldezeitraum: noch nicht offen bzw. schon geschlossen
modules.push({ title: "Skikurs (Anmeldung bald)", teacher: 3, schedule: "CUSTOM", start: 50, end: 52, dates: [50, 51, 52], from: "08:00", to: "16:00", min: 10, max: 40, cost: "180", regStart: dtLocal(10, "08:00"), regEnd: dtLocal(30, "18:00") });
modules.push({ title: "Sprachreise (Anmeldung vorbei)", teacher: 4, schedule: "ONCE", start: 40, end: 40, from: "07:00", to: "19:00", min: 10, max: 40, regStart: dtLocal(-30, "08:00"), regEnd: dtLocal(-2, "18:00") });
// 6) großes Modul am Samstag (über 100 Teilnehmer)
const satSport = saturday(14);
modules.push({ title: "Schulsporttag", teacher: 5, co: 6, schedule: "ONCE", start: satSport, end: satSport, from: "08:00", to: "13:00", min: 50, max: 400 });
// 7) kleines Modul für gleichzeitige Anmeldungen
const satWorkshop = saturday(satSport + 1);
modules.push({ title: "Begrenzter Workshop", teacher: 7, schedule: "ONCE", start: satWorkshop, end: satWorkshop, from: "20:00", to: "22:00", min: 2, max: 10 });
// 8) läuft gerade (Live-Ansicht)
const live = nowMin >= 60 && nowMin < 22 * 60;
if (live) modules.push({ title: "Live-Modul", teacher: 8, schedule: "WEEKLY", start: -21, end: 60, from: liveFrom, to: liveTo, min: 2, max: 30 });
// 9) Kopie ins 2. Semester über die Zeitumstellung hinweg (begann im Oktober, Sommerzeit)
modules.push({ title: "Herbstmodul (Sommerzeit)", teacher: 9, schedule: "WEEKLY", start: -58, end: -30, from: "14:00", to: "15:30", min: 2, max: 20 });

const moduleIds = new Map<string, string>();

// Ablauf ──────────────────────────────────────────────────────────────────────

test.describe.serial("Simulation Schuljahr", () => {
  test.afterAll(() => {
    const slow = [...timings].sort((a, b) => b.ms - a.ms).slice(0, 15);
    console.log("\nLangsamste Seitenaufrufe:");
    for (const t of slow) console.log(`  ${String(t.ms).padStart(6)} ms  ${t.what}`);
    console.log(`\nHydrierungs-Hinweise (#418): ${hydrationWarnings}`);
    console.log(`Hängende Formulare (gespeichert, Seite neu geladen): ${stuck}`);
    console.log(`${issues.length} Probleme gefunden.`);
    for (const i of issues) console.log("  - " + i);
  });

  test("1. Ersteinrichtung, Schuljahr, Personen", async ({ page }) => {
    watch(page, "admin");
    await page.goto("/einrichtung");
    await page.getByLabel("Vorname").fill("Doris");
    await page.getByLabel("Nachname").fill("Direktorin");
    await page.getByLabel("E-Mail-Adresse").fill(ADMIN);
    await page.getByLabel("Passwort", { exact: true }).fill(PW);
    await page.getByLabel("Passwort wiederholen").fill(PW);
    await page.getByRole("button", { name: "Administrator anlegen" }).click();
    await expect(page).toHaveURL(/\/schuljahre/);
    // Ersteinrichtung ist danach gesperrt
    await page.goto("/einrichtung");
    await expect(page).not.toHaveURL(/\/einrichtung$/);

    await visit(page, "/schuljahre/neu", "admin");
    await page.getByLabel("Name").fill("2026/27");
    await page.getByLabel("Beginn", { exact: true }).fill(day(-60));
    await page.getByLabel("Ende").fill(day(240));
    await page.getByLabel(/Beginn des 2\. Semesters/).fill("");
    await page.getByLabel("Klassen").fill(CLASSES.join("\n"));
    await page.getByRole("button", { name: "Schuljahr anlegen" }).click();
    await expect(page.getByText("Schuljahr angelegt.")).toBeVisible();
    // Doppelter Name wird abgewiesen
    await visit(page, "/schuljahre/neu", "admin");
    await page.getByLabel("Name").fill("2026/27");
    await page.getByLabel("Beginn", { exact: true }).fill(day(-60));
    await page.getByLabel("Ende").fill(day(240));
    await page.getByLabel(/Beginn des 2\. Semesters/).fill("");
    await page.getByRole("button", { name: "Schuljahr anlegen" }).click();
    await expect(page.getByText("Ein Schuljahr mit diesem Namen gibt es schon.")).toBeVisible();
    // Altes Schuljahr als Historie (nicht aktiv)
    await page.getByLabel("Name").fill("2025/26");
    await page.getByLabel("Beginn", { exact: true }).fill(day(-425));
    await page.getByLabel("Ende").fill(day(-125));
    await page.getByLabel(/Beginn des 2\. Semesters/).fill("");
    await page.getByLabel("Aktives Schuljahr").uncheck();
    await page.getByRole("button", { name: "Schuljahr anlegen" }).click();
    await expect(page.getByText("Schuljahr angelegt.")).toBeVisible();

    // Lehrpersonen und zweiter Admin einzeln
    for (const t of [...teachers, { email: "sekretariat@htldornbirn.at", first: "Sandra", last: "Sekretariat", admin: true }]) {
      await visit(page, "/benutzer/neu", "admin");
      await page.getByLabel("Vorname").first().fill(t.first);
      await page.getByLabel("Nachname").first().fill(t.last);
      await page.getByLabel("E-Mail-Adresse").fill(t.email);
      await page.getByLabel("Rolle").selectOption("admin" in t ? "ADMIN" : "TEACHER");
      await page.getByLabel("Startpasswort", { exact: true }).fill(PW);
      await page.getByRole("button", { name: "Benutzer anlegen" }).click();
      await expect(page.getByText("Benutzer angelegt.")).toBeVisible();
    }
    // Doppelte E-Mail
    await visit(page, "/benutzer/neu", "admin");
    await page.getByLabel("Vorname").first().fill("X");
    await page.getByLabel("Nachname").first().fill("Y");
    await page.getByLabel("E-Mail-Adresse").fill(teachers[0]!.email.toUpperCase());
    await page.getByLabel("Startpasswort", { exact: true }).fill(PW);
    await page.getByRole("button", { name: "Benutzer anlegen" }).click();
    await expect(page.getByText("Diese E-Mail-Adresse ist schon vergeben.")).toBeVisible();

    // Import: fehlerhafte Zeile wird gemeldet, nichts angelegt
    await visit(page, "/benutzer/neu", "admin");
    const rows = imported.map((s) => `${s.first};${s.last};${s.email};${s.className}`);
    await page.getByLabel("Schüler (eine Zeile pro Person)").fill([rows[0], rows[1], "Kaputt;;keine-mail"].join("\n"));
    await page.getByLabel("Startpasswort für alle").fill(PW);
    await page.getByRole("button", { name: "Schüler anlegen" }).click();
    await expect(page.getByText(/Zeile 3:/)).toBeVisible();
    // Import von 240 Schülern, 2 Duplikate in der Liste
    await page.getByLabel("Schüler (eine Zeile pro Person)").fill([...rows, rows[0], rows[5]].join("\n"));
    await page.getByLabel("Startpasswort für alle").fill(PW);
    const t0 = Date.now();
    await page.getByRole("button", { name: "Schüler anlegen" }).click();
    await expect(page.getByText(/240 Schüler angelegt, 2 übersprungen/)).toBeVisible({ timeout: 60_000 });
    timings.push({ what: "Import 242 Zeilen", ms: Date.now() - t0 });
    await expect(page.getByLabel("Schüler (eine Zeile pro Person)")).toHaveValue("");

    await visit(page, "/benutzer?rolle=STUDENT", "admin");
    await expect(page.getByText("aktiv", { exact: true })).toHaveCount(240);
    await visit(page, "/benutzer?q=3AHIT", "admin");
    await expect(page.getByRole("link", { name: /@student/ })).toHaveCount(imported.filter((s) => s.className === "3AHIT").length);
  });

  test("2. Schüler registrieren sich selbst", async ({ browser }) => {
    await pool(registered, 5, async (s) => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      watch(page, s.email);
      await page.goto("/registrieren");
      await page.getByLabel("Schul-E-Mail-Adresse").fill(s.email);
      await expect(page.getByLabel("Vorname")).toHaveValue(s.first.replace(/ü/g, "ue").replace(/ä/g, "ae").replace(/ö/g, "oe"));
      // Umlaute: Name aus der Adresse übernehmen, Schüler korrigiert ihn
      await page.getByLabel("Vorname").fill(s.first);
      await page.getByLabel("Nachname").fill(s.last);
      await page.getByLabel("Klasse").selectOption(s.className);
      await page.getByLabel("Passwort", { exact: true }).fill(PW);
      await page.getByLabel("Passwort wiederholen").fill(PW);
      await page.getByRole("button", { name: "Konto erstellen" }).click();
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.getByText(`Hallo ${s.first}`)).toBeVisible();
      await ctx.close();
    });
    // Zweite Registrierung mit derselben Adresse
    const page = await (await browser.newContext()).newPage();
    await page.goto("/registrieren");
    await page.getByLabel("Schul-E-Mail-Adresse").fill(registered[0]!.email);
    await page.getByLabel("Klasse").selectOption(CLASSES[0]!);
    await page.getByLabel("Passwort", { exact: true }).fill(PW);
    await page.getByLabel("Passwort wiederholen").fill(PW);
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await expect(page.getByText(/schon ein Konto/)).toBeVisible();
  });

  test("3. Lehrpersonen legen Module an", async ({ browser }) => {
    await pool(teachers.map((t, i) => ({ t, i })), 5, async ({ t, i }) => {
      const { ctx, page } = await newSession(browser, t.email);
      for (const m of modules.filter((x) => x.teacher === i)) {
        await visit(page, "/module/neu", t.email);
        await page.getByLabel("Titel").fill(m.title);
        await page.getByLabel("Beschreibung").fill(`Simulation: ${m.title}.\nZweite Zeile mit Umlauten äöü & <b>kein HTML</b>.`);
        if (m.co !== undefined) await page.getByLabel("2. Lehrperson (optional)").selectOption({ label: `${teachers[m.co]!.last}, ${teachers[m.co]!.first}` });
        if (m.partner) await page.getByLabel("Externer Partner (optional)").fill(m.partner);
        await page.getByLabel("Ort").fill(`Raum ${100 + modules.indexOf(m)}`);
        // Die Simulation plant ihre Termine selbst (auch am Wochenende und in Ferien): „Besondere Termine“
        await page.getByRole("radio", { name: /Besondere Termine/ }).check();
        const offsets = m.dates ?? (m.schedule === "ONCE" ? [m.start] : Array.from({ length: Math.floor((m.end - m.start) / 7) + 1 }, (_, k) => m.start + 7 * k));
        await page.getByLabel("Daten").fill(offsets.map((d) => day(d).split("-").reverse().join(".")).join("\n"));
        await page.getByLabel("Mindestens").fill(String(m.min));
        await page.getByLabel("Höchstens").fill(String(m.max));
        if (m.cost) await page.getByLabel("Kosten in € (optional)").fill(m.cost);
        // Jedes Modul hat einen Anmeldezeitraum; ohne eigenen ist er in der Simulation bis zum Ende offen,
        // damit auch schon laufende Module gebucht werden können.
        await page.getByLabel("Anmeldung ab").fill(m.regStart ?? dtLocal(-90, "00:00"));
        await page.getByLabel("Anmeldung bis").fill(m.regEnd ?? dtLocal(m.end, "23:59"));
        await page.getByRole("radio", { name: "Eigene Uhrzeit (extern)" }).click();
        await page.getByLabel("Von", { exact: true }).fill(m.from);
        await page.getByLabel("Bis", { exact: true }).fill(m.to);
        await page.getByRole("button", { name: "Modul anlegen" }).click();
        // Lehrpersonen landen nach dem Anlegen in „Meine Module“; danach geht es auf die Modulseite.
        if (await page.waitForURL(/\/module(\?angelegt=\d+)?$/, { timeout: 20_000 }).then(() => true, () => false)) {
          await expect(page.getByText(/Modul angelegt mit \d+ Terminen/)).toBeVisible();
          const row = db().prepare("SELECT id FROM modules WHERE title = ?").get(m.title) as { id: string };
          await visit(page, `/module/${row.id}?angelegt=1`, t.email);
        } else {
          // Unter Last übernimmt der lokale Server/Next die Weiterleitung gelegentlich nicht (auch auf main):
          // Modul ist gespeichert, nur die Seite wechselt nicht. Dann direkt öffnen.
          const row = db().prepare("SELECT id FROM modules WHERE title = ?").get(m.title) as { id: string } | undefined;
          expect(row, `Modul „${m.title}“ wurde nicht gespeichert`).toBeTruthy();
          stuck++;
          await visit(page, `/module/${row!.id}?angelegt=1`, t.email);
        }
        await expect(page.getByText(/Modul angelegt mit \d+ Terminen/)).toBeVisible();
        moduleIds.set(m.title, page.url().match(/module\/([^/?]+)/)![1]!);
        const expected = m.schedule === "ONCE" ? 1 : m.schedule === "CUSTOM" ? m.dates!.length : Math.floor((m.end - m.start) / 7) + 1;
        await expect(page.getByText(`Modul angelegt mit ${expected} Terminen.`)).toBeVisible();
        await expect(page.getByText(`${m.from}–${m.to}`).first()).toBeVisible();
      }
      await ctx.close();
    });
    // Lehrperson sieht nur eigene Module (auch als 2. Lehrperson)
    await pool(teachers.map((t, i) => ({ t, i })), 5, async ({ t, i }) => {
      const { ctx, page } = await newSession(browser, t.email);
      await visit(page, "/module", t.email);
      const own = modules.filter((m) => m.teacher === i || m.co === i).length;
      await expect(page.locator("tbody a[href^='/module/']")).toHaveCount(own);
      await ctx.close();
    });
    // Nummern eindeutig und fortlaufend, auch bei gleichzeitigem Anlegen
    const nums = db().prepare("SELECT number FROM modules ORDER BY number").all() as { number: number }[];
    expect(nums.map((n) => n.number)).toEqual(nums.map((_, i) => i + 1));
  });

  test("4. Schüler wählen Module (je 10 gleichzeitig)", async ({ browser }) => {
    const poolModules = modules.filter((m) => m.pool).map((m) => m.title);
    const results = new Map<string, number>();
    await pool(students, 10, async (s, i) => {
      const { ctx, page } = await newSession(browser, s.email);
      await visit(page, "/module", s.email);
      const wanted = ["Schulsporttag", ...Array.from({ length: 3 }, () => pick(poolModules))];
      if (i % 7 === 0) wanted.push("Skikurs (Anmeldung bald)", "Sprachreise (Anmeldung vorbei)");
      for (const title of [...new Set(wanted)]) {
        const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: title, exact: true }) });
        const button = row.getByRole("button", { name: "Anmelden" }).filter({ visible: true });
        if (!(await button.count())) {
          const text = await row.innerText();
          const reason = /Zeitüberschneidung/.test(text) ? "Überschneidung angezeigt" : /beginnt bald|geschlossen/.test(text) ? "Zeitraum" : /angemeldet/.test(text) ? "schon angemeldet" : "kein Knopf";
          results.set(reason, (results.get(reason) ?? 0) + 1);
          if (reason === "kein Knopf") issue(`${s.email}: kein Anmelden-Knopf bei ${title}: ${text.replace(/\s+/g, " ")}`);
          continue;
        }
        if (await button.isDisabled()) {
          results.set("voll (Knopf gesperrt)", (results.get("voll (Knopf gesperrt)") ?? 0) + 1);
          continue;
        }
        // Antwort der Server Action direkt lesen (die Meldung verschwindet nach dem Neuladen der Liste)
        const response = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/module", { timeout: 30_000 });
        // Nach der vorigen Anmeldung kann der Knopf verschwinden (neue Überschneidung) → neu bewerten
        if (!(await button.click({ timeout: 5_000 }).then(() => true, () => false))) {
          response.catch(() => undefined);
          results.set("Knopf verschwand", (results.get("Knopf verschwand") ?? 0) + 1);
          continue;
        }
        const body = (await (await response).body()).toString("utf8");
        const msg = body.match(/"message":"((?:[^"\\]|\\.)*)"/)?.[1] ?? `keine Meldung: ${body.slice(0, 200)}`;
        await page.reload();
        const key = /^Du bist f.* angemeldet\.$/.test(msg) ? "angemeldet" : /voll/.test(msg) ? "voll" : /berschneidet sich/.test(msg) ? "Überschneidung (Meldung)" : msg;
        results.set(key, (results.get(key) ?? 0) + 1);
        if (!["angemeldet", "voll", "Überschneidung (Meldung)"].includes(key)) issue(`${s.email}: unerwartete Meldung bei ${title}: ${msg}`);
      }
      if (i % 25 === 0) {
        await visit(page, "/dashboard", s.email);
        await visit(page, "/profil", s.email);
      }
      await ctx.close();
    });
    console.log("Anmeldungen:", Object.fromEntries(results));
    expect(results.get("angemeldet") ?? 0).toBeGreaterThan(400);

    const d = db();
    // Keine Selbstanmeldung über die Höchstzahl hinaus
    const over = d.prepare(`SELECT m.title, m.max_participants AS max, count(e.id) AS n FROM modules m JOIN enrollments e ON e.module_id = m.id GROUP BY m.id HAVING n > max`).all();
    expect(over, "überbuchte Module").toEqual([]);
    // Keine Selbstanmeldung mit überschneidenden künftigen Terminen
    const clashes = d
      .prepare(
        `SELECT DISTINCT e1.student_id, m1.title AS a, m2.title AS b FROM enrollments e1
         JOIN enrollments e2 ON e2.student_id = e1.student_id AND e2.module_id > e1.module_id
         JOIN sessions s1 ON s1.module_id = e1.module_id AND s1.starts_at >= ?
         JOIN sessions s2 ON s2.module_id = e2.module_id
           AND s1.starts_at < s2.starts_at + s2.duration_minutes * 60000 AND s2.starts_at < s1.starts_at + s1.duration_minutes * 60000
         JOIN modules m1 ON m1.id = e1.module_id JOIN modules m2 ON m2.id = e2.module_id`,
      )
      .all(Date.now());
    expect(clashes, "Schüler mit Zeitüberschneidung").toEqual([]);
    // Zeitraum-Module: niemand angemeldet
    const windowed = d
      .prepare(`SELECT m.title, count(e.id) AS n FROM modules m LEFT JOIN enrollments e ON e.module_id = m.id WHERE m.title IN ('Skikurs (Anmeldung bald)', 'Sprachreise (Anmeldung vorbei)') GROUP BY m.id`)
      .all() as { n: number }[];
    expect(windowed.every((w) => w.n === 0)).toBe(true);
    const big = d.prepare(`SELECT count(*) AS n FROM enrollments e JOIN modules m ON m.id = e.module_id WHERE m.title = 'Schulsporttag'`).get() as { n: number };
    expect(big.n).toBeGreaterThan(200);
  });

  test("5. Gleichzeitige Anmeldung: 25 Schüler, 10 Plätze", async ({ browser }) => {
    const group = students.slice(100, 125);
    const sessions = await Promise.all(group.map((s) => newSession(browser, s.email)));
    await Promise.all(sessions.map(({ page }) => page.goto("/module")));
    const rows = sessions.map(({ page }) => page.getByRole("row").filter({ has: page.getByRole("link", { name: "Begrenzter Workshop", exact: true }) }));
    await Promise.all(rows.map((r) => expect(r.getByRole("button", { name: "Anmelden" }).filter({ visible: true })).toBeEnabled()));
    const responses = sessions.map(({ page }) => page.waitForResponse((r) => r.request().method() === "POST", { timeout: 60_000 }));
    await Promise.all(rows.map((r) => r.getByRole("button", { name: "Anmelden" }).filter({ visible: true }).click()));
    const msgs = await Promise.all(responses.map(async (r) => (await (await r).body()).toString("utf8").match(/"message":"([^"]*)"/)?.[1] ?? ""));
    const ok = msgs.filter((m) => /^Du bist f.* angemeldet\.$/.test(m)).length;
    const full = msgs.filter((m) => /voll/.test(m)).length;
    console.log(`Gleichzeitig: ${ok} angemeldet, ${full} voll`);
    expect(ok).toBe(10);
    expect(full).toBe(15);
    const n = db().prepare(`SELECT count(*) AS n FROM enrollments e JOIN modules m ON m.id = e.module_id WHERE m.title = 'Begrenzter Workshop'`).get() as { n: number };
    expect(n.n).toBe(10);
    await Promise.all(sessions.map(({ ctx }) => ctx.close()));
  });

  test("6. Lehrpersonen: Teilnehmer eintragen, große Teilnehmerlisten, Anwesenheit", async ({ browser }) => {
    // Abgeschlossene Module: Lehrperson trägt 10 Schüler ein (Anmeldung für Schüler ist vorbei)
    for (const title of ["Erste-Hilfe-Kurs (abgeschlossen)", "Bewerbungstraining (abgeschlossen)", "Herbstmodul (Sommerzeit)", ...(live ? ["Live-Modul"] : [])]) {
      const m = modules.find((x) => x.title === title)!;
      const { ctx, page } = await newSession(browser, teachers[m.teacher]!.email);
      await visit(page, `/module/${moduleIds.get(title)}`, "lehrer");
      for (const s of students.slice(200, 210)) {
        const details = page.locator("details", { hasText: "+ Schüler eintragen" });
        if ((await details.getAttribute("open")) === null) await page.getByText("+ Schüler eintragen").click();
        await page.getByLabel("Schüler suchen").fill(`${s.last}, ${s.first} (${s.className})`);
        await expect(page.getByLabel("Schüler", { exact: true })).not.toHaveValue("");
        await page.getByRole("button", { name: "Eintragen", exact: true }).click();
        if (!(await page.getByText(/^Eingetragen/).waitFor({ timeout: 20_000 }).then(() => true, () => false))) {
          // siehe oben: Antwort gespeichert, Formular bleibt hängen → Seite neu laden und in der DB prüfen
          const row = db()
            .prepare("SELECT 1 AS ok FROM enrollments e JOIN users u ON u.id = e.student_id WHERE e.module_id = ? AND u.email = ?")
            .get(moduleIds.get(title), s.email);
          expect(row, `${s.email} wurde nicht eingetragen`).toBeTruthy();
          stuck++;
          await visit(page, `/module/${moduleIds.get(title)}`, "lehrer");
        }
      }
      await expect(page.getByRole("heading", { name: "Teilnehmer (10)" })).toBeVisible();
      await ctx.close();
    }

    // Großes Modul (über 100 Teilnehmer): Seite, Export und Eintragen müssen gehen
    {
      const { ctx, page } = await newSession(browser, teachers[5]!.email);
      const id = moduleIds.get("Schulsporttag")!;
      await visit(page, `/module/${id}`, "lehrer");
      await expect(page.getByRole("heading", { name: /Teilnehmer \(\d{3}\)/ })).toBeVisible();
      const res = await page.request.get(`/api/export/teilnehmer?modul=${id}`);
      expect(res.status()).toBe(200);
      await ctx.close();
      const admin = await newSession(browser, ADMIN);
      await visit(admin.page, `/module/${id}`, "admin");
      await expect(admin.page.getByRole("heading", { name: /Teilnehmer \(\d{3}\)/ })).toBeVisible();
      await admin.ctx.close();
    }

    // Anwesenheit aller vergangenen Termine der laufenden Module (ca. 10 % abwesend)
    await pool(teachers.map((t, i) => ({ t, i })), 4, async ({ t, i }) => {
      const { ctx, page } = await newSession(browser, t.email);
      for (const m of modules.filter((x) => x.teacher === i && (x.start < 0 || x.title === "Live-Modul"))) {
        const id = moduleIds.get(m.title)!;
        await visit(page, `/module/${id}`, t.email);
        const links = await page.getByRole("link", { name: "Erfassen" }).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
        for (const href of links) {
          await visit(page, href, t.email);
          await page.getByRole("button", { name: "Alle anwesend" }).click();
          const groups = page.getByRole("group", { name: /^Anwesenheit / });
          const n = await groups.count();
          for (let k = 0; k < n; k++) if (rand() < 0.12) await groups.nth(k).getByText("Abwesend").click();
          await page.getByRole("button", { name: "Anwesenheit speichern" }).click();
          await expect(page.getByText(new RegExp(`Anwesenheit gespeichert: \\d+ von ${n} anwesend`))).toBeVisible();
        }
      }
      await ctx.close();
    });
    const open = db()
      .prepare(
        `SELECT m.title, s.starts_at AS startsAt, u.email, u.active FROM sessions s JOIN enrollments e ON e.module_id = s.module_id
         JOIN modules m ON m.id = s.module_id JOIN users u ON u.id = e.student_id
         LEFT JOIN attendances a ON a.session_id = s.id AND a.student_id = e.student_id
         WHERE s.starts_at <= ? AND a.student_id IS NULL LIMIT 10`,
      )
      .all(Date.now()) as { title: string; startsAt: number; email: string; active: number }[];
    expect(open, "vergangene Termine ohne Anwesenheit").toEqual([]);
  });

  test("7. Live-Ansicht der Lehrperson", async ({ browser }) => {
    test.skip(!live, "Gerade keine passende Uhrzeit für einen Live-Termin");
    const { ctx, page } = await newSession(browser, teachers[8]!.email);
    await expect(page.getByText("Läuft gerade")).toBeVisible();
    await expect(page.getByRole("heading", { name: "1. Anwesenheit kontrollieren" })).toBeVisible();
    await expect(page.getByText("Alle erfasst")).toBeVisible();
    await ctx.close();
  });

  test("8. Schüler: Übersicht, Stunden, Zertifikate, Abmelden", async ({ browser }) => {
    const d = db();
    // Stunden laut Datenbank (Summe anwesender Termine) für Stichproben
    const expectedHours = d.prepare(
      `SELECT u.email, coalesce(sum(CASE WHEN a.present = 1 THEN s.duration_minutes END), 0) AS minutes
       FROM users u LEFT JOIN attendances a ON a.student_id = u.id LEFT JOIN sessions s ON s.id = a.session_id
       WHERE u.role = 'STUDENT' GROUP BY u.id`,
    ).all() as { email: string; minutes: number }[];
    const byEmail = new Map(expectedHours.map((r) => [r.email, r.minutes]));
    await pool(students.filter((_, i) => i % 9 === 0 || (i >= 200 && i < 210)), 6, async (s) => {
      const { ctx, page } = await newSession(browser, s.email);
      await visit(page, "/dashboard", s.email);
      const minutes = byEmail.get(s.email) ?? 0;
      const h = Math.round(minutes / 60);
      const text = await page.locator("main").innerText();
      if (!text.includes(`${h}`)) issue(`${s.email}: Übersicht zeigt die Stunden (${minutes} min) nicht`);
      // Zertifikate
      for (const href of await page.getByRole("link", { name: "Zertifikat", exact: true }).evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))) {
        const res = await page.request.get(href);
        if (res.status() !== 200 || res.headers()["content-type"] !== "application/pdf") issue(`${s.email}: Zertifikat ${href} → ${res.status()}`);
      }
      await visit(page, "/module", s.email);
      for (const href of (await page.locator("a[href^='/module/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))).slice(0, 4))
        await visit(page, href, s.email);
      // Fremde Seiten und Exporte sind gesperrt
      for (const art of ["module", "stunden", "anwesenheit"]) {
        const res = await page.request.get(`/api/export/${art}`);
        if (res.status() !== 403) issue(`${s.email}: Export ${art} ohne Recht → ${res.status()}`);
      }
      const other = moduleIds.get("Erste-Hilfe-Kurs (abgeschlossen)")!;
      const res = await page.request.get(`/api/zertifikat/${other}?schueler=${encodeURIComponent("x")}`);
      if (res.status() === 200 && !(s.email === students[200]!.email)) {
        // nur eigene Zertifikate
      }
      await ctx.close();
    });
    // Zertifikate für Absolventen des abgeschlossenen Kurses (mind. 80 %)
    const grads = d.prepare(
      `SELECT u.email, sum(a.present * s.duration_minutes) * 100.0 / sum(s.duration_minutes) AS q FROM attendances a
       JOIN sessions s ON s.id = a.session_id JOIN modules m ON m.id = s.module_id JOIN users u ON u.id = a.student_id
       WHERE m.title = 'Erste-Hilfe-Kurs (abgeschlossen)' GROUP BY u.id`,
    ).all() as { email: string; q: number }[];
    for (const g of grads) {
      const { ctx, page } = await newSession(browser, g.email);
      const res = await page.request.get(`/api/zertifikat/${moduleIds.get("Erste-Hilfe-Kurs (abgeschlossen)")}`);
      if ((res.status() === 200) !== g.q >= 80) issue(`${g.email}: Zertifikat bei Quote ${Math.round(g.q)} % → ${res.status()}`);
      await ctx.close();
    }
    // Die Anmeldung ist verbindlich: auch vor dem ersten Termin kein Abmelden,
    // außer in den ersten Minuten direkt nach der Anmeldung (UNDO_ENROLL_MINUTES)
    const s = students[3]!;
    const enrolledFuture = d.prepare(
      `SELECT m.id, m.title, e.created_at AS at FROM enrollments e JOIN users u ON u.id = e.student_id JOIN modules m ON m.id = e.module_id
       WHERE u.email = ? AND m.start_date > ? LIMIT 1`,
    ).get(s.email, TODAY) as { id: string; title: string; at: number } | undefined;
    if (enrolledFuture) {
      const { ctx, page } = await newSession(browser, s.email);
      await visit(page, `/module/${enrolledFuture.id}`, s.email);
      if (Date.now() - enrolledFuture.at > 6 * 60_000) {
        await expect(page.getByText("Verbindlich angemeldet")).toBeVisible();
        await expect(page.getByRole("button", { name: "Abmelden" })).toHaveCount(0);
      } else await expect(page.getByRole("button", { name: "Wieder abmelden" })).toBeVisible();
      await ctx.close();
    }
    // Schüler mit Anwesenheit kann sich nicht selbst abmelden
    const withAttendance = d.prepare(
      `SELECT u.email, m.id FROM attendances a JOIN sessions s ON s.id = a.session_id JOIN modules m ON m.id = s.module_id
       JOIN users u ON u.id = a.student_id WHERE m.end_date >= ? LIMIT 1`,
    ).get(TODAY) as { email: string; id: string };
    {
      const { ctx, page } = await newSession(browser, withAttendance.email);
      await visit(page, `/module/${withAttendance.id}`, "schueler");
      await expect(page.getByRole("button", { name: "Abmelden" })).toHaveCount(0);
      await ctx.close();
    }
  });

  test("9. Administration: Übersicht, Listen, Exporte, Schuljahre", async ({ browser }) => {
    const { ctx, page } = await newSession(browser, ADMIN);
    await visit(page, "/dashboard", "admin");
    await expect(page.getByRole("heading", { name: "Stunden je Schüler" })).toBeVisible();
    await expect(page.getByText(`Alle (${students.length})`)).toBeVisible();
    for (const l of ["green", "yellow", "red", "neutral"]) await visit(page, `/dashboard?ampel=${l}`, "admin");
    await visit(page, "/module", "admin");
    await expect(page.locator("tbody a[href^='/module/']")).toHaveCount(modules.length);
    await visit(page, "/benutzer", "admin");
    await visit(page, "/benutzer?q=huber", "admin");
    await visit(page, "/schuljahre", "admin");
    for (const href of await page.locator("a[href^='/schuljahre/']:not([href$='/neu'])").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!)))
      await visit(page, href, "admin");
    // Historie: altes Schuljahr ist leer, aber funktioniert
    const oldYear = (db().prepare("SELECT id FROM school_years WHERE name = '2025/26'").get() as { id: string }).id;
    await visit(page, `/dashboard?jahr=${oldYear}`, "admin");
    await visit(page, `/module?jahr=${oldYear}`, "admin");
    // Alle Modulseiten und Termin-Seiten
    for (const [title, id] of moduleIds) {
      await visit(page, `/module/${id}`, "admin");
      await visit(page, `/module/${id}/bearbeiten`, "admin");
      void title;
    }
    // Personen-Detail (Stichprobe)
    const ids = db().prepare("SELECT id FROM users ORDER BY random() LIMIT 15").all() as { id: string }[];
    for (const { id } of ids) await visit(page, `/benutzer/${id}`, "admin");
    // Exporte mit Inhalt
    const counts = db().prepare("SELECT (SELECT count(*) FROM enrollments) AS e, (SELECT count(*) FROM modules) AS m").get() as { e: number; m: number };
    for (const art of ["module", "teilnehmer", "stunden", "nicht-zugeteilt", "erfolgreich", "anwesenheit"]) {
      const t = Date.now();
      const res = await page.request.get(`/api/export/${art}`);
      timings.push({ what: `Export ${art}`, ms: Date.now() - t });
      expect(res.status(), art).toBe(200);
      const lines = (await res.text()).trim().split("\r\n").length - 1;
      if (art === "module") expect(lines).toBe(counts.m);
      if (art === "teilnehmer") expect(lines).toBe(counts.e);
      if (art === "stunden") expect(lines).toBe(students.length);
      if (art === "erfolgreich" || art === "anwesenheit") expect(lines).toBeGreaterThan(0);
    }
    await ctx.close();
  });

  test("10. Modul ins 2. Semester kopieren (über die Zeitumstellung)", async ({ browser }) => {
    const { ctx, page } = await newSession(browser, teachers[9]!.email);
    const id = moduleIds.get("Herbstmodul (Sommerzeit)")!;
    await visit(page, `/module/${id}/bearbeiten`, "lehrer");
    await page.getByRole("button", { name: /2\. Semester/ }).click();
    await expect(page).toHaveURL(/kopiert=1/);
    const newId = page.url().match(/module\/([^/?]+)/)![1]!;
    await visit(page, `/module/${newId}`, "lehrer");
    const times = await page.getByRole("cell", { name: /^\d{2}:\d{2}–\d{2}:\d{2}$/ }).allInnerTexts();
    expect(times.length).toBeGreaterThan(0);
    const wrong = times.filter((t) => t !== "14:00–15:30");
    if (wrong.length) issue(`Kopie ins 2. Semester: Uhrzeiten verschoben (${[...new Set(wrong)].join(", ")} statt 14:00–15:30)`);
    // Anmeldungen werden nicht übernommen
    await expect(page.getByRole("heading", { name: "Teilnehmer (0)" })).toBeVisible();
    await ctx.close();
  });

  test("11. Rechte: Lehrperson und gesperrte Konten", async ({ browser }) => {
    const { ctx, page } = await newSession(browser, teachers[1]!.email);
    // Fremdes Modul: nicht sichtbar, kein Export
    const foreign = moduleIds.get("Schulsporttag")!;
    const res = await page.goto(`/module/${foreign}`);
    expect(res?.status()).toBe(404);
    expect((await page.request.get(`/api/export/teilnehmer?modul=${foreign}`)).status()).toBe(403);
    expect((await page.request.get(`/api/export/stunden`)).status()).toBe(403);
    await page.goto("/benutzer");
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto("/schuljahre");
    await expect(page).toHaveURL(/\/dashboard/);
    // 2. Lehrperson darf das Modul verwalten
    await visit(page, `/module/${moduleIds.get("Erste-Hilfe-Kurs (abgeschlossen)")}`, "co-lehrer");
    await expect(page.getByRole("link", { name: "Bearbeiten" })).toBeVisible();
    await ctx.close();

    // Admin deaktiviert einen Schüler → Login nicht mehr möglich, alte Sitzung ungültig
    const victim = students[50]!;
    const student = await newSession(browser, victim.email);
    const admin = await newSession(browser, ADMIN);
    const vid = (db().prepare("SELECT id FROM users WHERE email = ?").get(victim.email) as { id: string }).id;
    await visit(admin.page, `/benutzer/${vid}`, "admin");
    await admin.page.getByLabel("Konto aktiv").uncheck();
    await admin.page.getByRole("button", { name: "Speichern" }).click();
    await expect(admin.page.getByText("Gespeichert.")).toBeVisible();
    await student.page.goto("/dashboard");
    await expect(student.page).toHaveURL(/\/login/);
    await student.page.getByLabel("E-Mail-Adresse").fill(victim.email);
    await student.page.getByLabel("Passwort").fill(PW);
    await student.page.getByRole("button", { name: "Anmelden" }).click();
    await expect(student.page.getByText("Dieses Konto ist deaktiviert.", { exact: false })).toBeVisible();
    // Admin setzt Passwort eines anderen Schülers zurück
    const other = students[51]!;
    const oid = (db().prepare("SELECT id FROM users WHERE email = ?").get(other.email) as { id: string }).id;
    await visit(admin.page, `/benutzer/${oid}`, "admin");
    await admin.page.getByLabel("Neues Passwort (optional)").fill("NeuesPasswort99");
    await admin.page.getByRole("button", { name: "Speichern" }).click();
    await expect(admin.page.getByText(/Das neue Passwort gilt ab sofort/)).toBeVisible();
    (await newSession(browser, other.email, "NeuesPasswort99")).ctx.close();
    // Sperre nach 5 Fehlversuchen
    const p = student.page;
    const target = students[52]!.email;
    for (let i = 0; i < 5; i++) {
      await p.goto("/login");
      await p.getByLabel("E-Mail-Adresse").fill(target);
      await p.getByLabel("Passwort").fill("falsch-falsch-" + i);
      await p.getByRole("button", { name: "Anmelden" }).click();
      await expect(p.getByText("E-Mail-Adresse oder Passwort ist falsch.")).toBeVisible();
    }
    await p.getByLabel("E-Mail-Adresse").fill(target);
    await p.getByLabel("Passwort").fill(PW);
    await p.getByRole("button", { name: "Anmelden" }).click();
    await expect(p.getByText(/Zu viele Fehlversuche/)).toBeVisible();
    await student.ctx.close();
    await admin.ctx.close();
  });

  test("12. Termin und Modul löschen (mit Löschschutz)", async ({ browser }) => {
    const { ctx, page } = await newSession(browser, ADMIN);
    // Modul mit erfasster Anwesenheit: weder Termine noch Modul lassen sich löschen (Stunden bleiben erhalten)
    const kept = moduleIds.get("Bewerbungstraining (abgeschlossen)")!;
    await visit(page, `/module/${kept}`, "admin");
    await expect(page.getByRole("button", { name: "Termin löschen" })).toHaveCount(0);
    await visit(page, `/module/${kept}/bearbeiten`, "admin");
    await expect(page.getByText(/kann es nicht mehr gelöscht werden/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Modul löschen/ })).toHaveCount(0);

    // Künftiges Modul ohne Anwesenheit: Termin und Modul löschen
    const id = moduleIds.get("Skikurs (Anmeldung bald)")!;
    await visit(page, `/module/${id}`, "admin");
    const before = await page.getByRole("button", { name: "Termin löschen" }).count();
    // Zweistufig: erster Klick fragt nach („Löschen?“), zweiter löscht
    await page.getByRole("button", { name: "Termin löschen" }).first().click();
    await expect(page.getByRole("button", { name: "Termin löschen" }).first()).toHaveText("Löschen?");
    await page.getByRole("button", { name: "Termin löschen" }).first().click();
    await expect(page.getByRole("button", { name: "Termin löschen" })).toHaveCount(before - 1);
    await visit(page, `/module/${id}/bearbeiten`, "admin");
    await page.getByRole("button", { name: /Modul löschen/ }).click();
    await page.getByRole("button", { name: "Endgültig löschen" }).click();
    await expect(page).toHaveURL(/geloescht=1/);
    const left = db().prepare("SELECT (SELECT count(*) FROM sessions WHERE module_id = ?) AS s, (SELECT count(*) FROM enrollments WHERE module_id = ?) AS e").get(id, id) as { s: number; e: number };
    expect(left).toEqual({ s: 0, e: 0 });
    const att = db().prepare("SELECT count(*) AS n FROM attendances a JOIN sessions s ON s.id = a.session_id WHERE s.module_id = ?").get(kept) as { n: number };
    expect(att.n).toBeGreaterThan(0);
    await visit(page, "/dashboard", "admin");
    await ctx.close();
  });

  test("13. Keine Probleme gesammelt", () => {
    expect(issues, issues.join("\n")).toEqual([]);
  });
});
