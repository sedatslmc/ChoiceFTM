# ChoiceFTM

**Digitale Verwaltungsplattform für schulische Wahlmodule.**

ChoiceFTM bildet den kompletten Ablauf eines Schuljahres ab: Administratoren verwalten Schuljahre, Module und Anmeldezeiträume, Lehrpersonen und externe Betreuer organisieren ihre Module und erfassen die Anwesenheit, Schülerinnen und Schüler melden sich an und sehen jederzeit ihren Fortschritt zum Jahresziel (standardmäßig **175 Stunden**).

> Eine Plattform, drei Benutzergruppen, ein gemeinsames System und eine zentrale Datenbasis.

Die vollständige fachliche Spezifikation steht in [`docs/SPEZIFIKATION.md`](docs/SPEZIFIKATION.md), der Entwicklungsstand in [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Technologie-Stack

ChoiceFTM läuft vollständig auf **Cloudflare** und ist so ausgelegt, dass es im kostenlosen Tarif betrieben werden kann.

| Bereich | Technologie | Warum |
|---|---|---|
| Framework | [Next.js 15](https://nextjs.org) (App Router, React 19) | Frontend und Backend in einem Projekt, Server Components und Server Actions, keine unnötigen Seitenneuladungen |
| Hosting | [Cloudflare Workers](https://developers.cloudflare.com/workers/) über [OpenNext](https://opennext.js.org/cloudflare) | Läuft weltweit nah an den Nutzern, kein Server zu betreiben |
| Datenbank | [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite) | Relationale Datenbank direkt in Cloudflare, kostenloses Kontingent reicht für eine Schule |
| PDF | [pdf-lib](https://pdf-lib.js.org) | Zertifikate werden beim Abruf erzeugt, ohne Dateispeicher |
| ORM | [Drizzle ORM](https://orm.drizzle.team) | Typsicher, sehr klein, native D1-Unterstützung, SQL-Migrationen |
| Sprache | TypeScript (strict) | Typsicherheit von der Datenbank bis zur Oberfläche |
| UI | Tailwind CSS 3, eigene Komponenten (`src/components/ui`), Lucide-Icons, Geist-Schrift | Einheitliches Designsystem, Hell-/Dunkelmodus, responsive |
| Authentifizierung | Eigene Sitzungsverwaltung (Sessions in D1), PBKDF2-SHA256 über Web Crypto | Sofort widerrufbar, ohne native Module; vorbereitet für OIDC/SAML-SSO |
| E-Mail | [Resend](https://resend.com) HTTP-API (optional) | Einladungen und Passwort-Links; ohne Schlüssel Ausgabe in der Konsole |
| Validierung / Tests | Zod / Vitest | Gemeinsame Regeln für Server und Formulare / schnelle Unit-Tests |

Die Architektur ist in [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md) beschrieben, das Deployment in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Gehostet wird über **Cloudflare Workers Builds**: Cloudflare baut und veröffentlicht jeden Push auf `main` automatisch, die Datenbank richtet sich beim ersten Aufruf selbst ein, und der erste Administrator wird im Browser unter `/einrichtung` angelegt.

---

## Schnellstart (lokale Entwicklung)

**Voraussetzungen:** Node.js ≥ 20.11 (empfohlen 22, siehe `.nvmrc`). Ein Cloudflare-Konto ist für die lokale Entwicklung **nicht** nötig: Wrangler simuliert D1 lokal im Ordner `.wrangler/`.

```bash
# 1. Abhängigkeiten installieren
npm install

# 2. Lokale Variablen anlegen
cp .dev.vars.example .dev.vars

# 3. Lokale Datenbank anlegen und Demodaten einspielen
npm run db:setup

# 4. Entwicklungsserver starten
npm run dev
```

Die Anwendung läuft dann unter <http://localhost:3000>. E-Mails (Einladungen, Passwort-Links) werden ohne `RESEND_API_KEY` in der Konsole ausgegeben. Administratoren sehen Einladungs- und Passwort-Links außerdem direkt in der Benutzerverwaltung.

Mit `npm run preview` läuft die App lokal im echten Cloudflare-Laufzeitsystem (workerd) unter <http://localhost:8787>.

### Demo-Konten

Alle Demo-Konten verwenden das Passwort **`ChoiceFTM-Demo1`**.

| Rolle | E-Mail |
|---|---|
| Administrator | `admin@choiceftm.local` |
| Lehrperson | `lehrer@choiceftm.local` |
| Externer Betreuer (Rotes Kreuz) | `betreuer@choiceftm.local` |
| Schüler (Klasse 3a) | `schueler@choiceftm.local` |

Zusätzlich legt der Seed 60 Schüler in acht Klassen, zwei weitere Lehrpersonen, Modulkategorien, Anbieter, das aktive Schuljahr 2026/27 und acht Demo-Module mit Terminen, eine offene Anmeldephase und Beispielanmeldungen an. Sam Schüler ist noch nirgends angemeldet und eignet sich zum Ausprobieren.

---

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver (mit lokalem D1) |
| `npm run preview` | Build und lokaler Test im Cloudflare-Laufzeitsystem |
| `npm run deploy` | Build und Deployment zu Cloudflare (Kommandozeile) |
| `npm run build` | Cloudflare-Build (Next.js + OpenNext), auch Build-Befehl von Workers Builds |
| `npm run build:next` | Nur Next.js-Build |
| `npm run lint` / `npm run typecheck` / `npm test` | ESLint / TypeScript / Unit-Tests |
| `npm run test:e2e` | End-to-End-Tests mit Playwright gegen den gebauten Worker (vorher `npm run db:setup` und `npm run build`) |
| `npm run db:generate` | Neue SQL-Migration aus `src/db/schema.ts` erzeugen |
| `npm run db:migrate:local` / `db:migrate:remote` | Migrationen auf lokale bzw. Cloudflare-D1 anwenden |
| `npm run db:seed:local` / `db:seed:remote` | Demodaten einspielen (remote nur für Test-Instanzen!) |
| `npm run db:setup` | Lokale Migrationen + Demodaten in einem Schritt |
| `npm run cf-typegen` | Typen für Cloudflare-Bindings neu erzeugen |

---

## Projektstruktur

```
drizzle/                 Versionierte SQL-Migrationen (erzeugt mit drizzle-kit)
scripts/seed.ts          Demo- und Testdaten (erzeugt SQL für D1)
wrangler.jsonc           Cloudflare-Konfiguration (Worker, D1)
src/
  db/
    schema.ts            Datenbankmodell (alle Bereiche, kommentiert)
    index.ts             Datenbankzugriff (getDb)
  app/
    (auth)/              Öffentliche Seiten: Anmeldung, Passwort vergessen/zurücksetzen
    (app)/               Geschützter Bereich mit Seitenleiste
      dashboard/         Rollenabhängige Dashboards (Admin, Lehrperson, Schüler)
      admin/…            Administration: Benutzer, Schuljahre, Anmeldungen & Zuteilung, Einstellungen
      module/            Modulverwaltung (Admin: alle, Lehrperson: eigene) mit Terminen
      termine/           Terminübersicht für Lehrpersonen
      teilnehmer/        Teilnehmerübersicht für Lehrpersonen
      schueler/          Module entdecken, Meine Anmeldungen
      profil/            Eigenes Profil, Passwort ändern
    api/health/          Statusprüfung für Monitoring
  components/
    ui/                  Designsystem: Button, Card, Badge, Table, Input, …
    layout/              App-Shell, Navigation, Logo, Theme-Umschalter
    users/               Komponenten der Benutzerverwaltung
    modules/, school-years/, settings/  Formulare und Bausteine je Bereich
  lib/
    auth/                Sitzungen, Passwort-Hashing, Tokens, Rechteverwaltung
    services/            Geschäftslogik (Stundenberechnung, Terminerzeugung, Module)
    time.ts              Zeitzonen-Hilfen (Europe/Berlin ↔ UTC)
    validation/          Zod-Schemas
    navigation.ts        Rollenbasierte Navigation
  server/                Server Actions (Schreibzugriffe mit Berechtigungsprüfung)
  middleware.ts          Umleitung nicht angemeldeter Besucher
tests/                   Unit-Tests
docs/                    Spezifikation, Architektur, Roadmap
```

---

## Mitarbeiten

Wie Branches, Commits, Pull Requests und Datenbankänderungen ablaufen, steht in [`CONTRIBUTING.md`](CONTRIBUTING.md). Jede Phase der Roadmap wird als eigener Pull Request umgesetzt.

## Datenschutz

ChoiceFTM verarbeitet personenbezogene Daten von Schülerinnen und Schülern. Es werden nur die für den Betrieb notwendigen Daten gespeichert (Name, E-Mail, Klasse, Rolle, Anmeldungen, Anwesenheiten). Hinweise zu DSGVO (EU-Standort für D1), Protokollierung und Sicherungen stehen in [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md#sicherheit-und-datenschutz).
