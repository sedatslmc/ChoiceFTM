# ChoiceFTM

**Digitale Verwaltungsplattform für schulische Wahlmodule.**

ChoiceFTM bildet den kompletten Ablauf eines Schuljahres ab: Administratoren verwalten Schuljahre, Module und Anmeldezeiträume, Lehrpersonen und externe Betreuer organisieren ihre Module und erfassen die Anwesenheit, Schülerinnen und Schüler melden sich an und sehen jederzeit ihren Fortschritt zum Jahresziel (standardmäßig **175 Stunden**).

> Eine Plattform, drei Benutzergruppen, ein gemeinsames System und eine zentrale Datenbasis.

Die vollständige fachliche Spezifikation steht in [`docs/SPEZIFIKATION.md`](docs/SPEZIFIKATION.md), der Entwicklungsstand in [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Technologie-Stack

| Bereich | Technologie | Warum |
|---|---|---|
| Framework | [Next.js 15](https://nextjs.org) (App Router, React 19) | Frontend und Backend in einem Projekt, Server Components und Server Actions, keine unnötigen Seitenneuladungen |
| Sprache | TypeScript (strict) | Typsicherheit von der Datenbank bis zur Oberfläche |
| Datenbank | PostgreSQL 16 | Relationale, bewährte Datenbank |
| ORM | [Prisma 6](https://www.prisma.io) | Typsicheres Datenmodell, versionierte Migrationen |
| UI | Tailwind CSS 3, eigene Komponenten (`src/components/ui`), Lucide-Icons, Geist-Schrift | Einheitliches Designsystem, Hell-/Dunkelmodus, responsive |
| Authentifizierung | Eigene Sitzungsverwaltung (serverseitige Sessions in PostgreSQL), Argon2id | Volle Kontrolle, sofort widerrufbar; vorbereitet für OIDC/SAML-SSO |
| Validierung | Zod | Gemeinsame Regeln für Server und Formulare |
| Tests | Vitest | Schnelle Unit-Tests |
| E-Mail | Nodemailer (SMTP), lokal Mailpit | Passwort-Links und Einladungen |

Die Architektur ist in [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md) beschrieben.

---

## Schnellstart (lokale Entwicklung)

**Voraussetzungen:** Node.js ≥ 20.11 (empfohlen 22, siehe `.nvmrc`), Docker (für PostgreSQL und Mailpit) oder eine eigene PostgreSQL-Instanz.

```bash
# 1. Abhängigkeiten installieren
npm install

# 2. Umgebungsvariablen anlegen
cp .env.example .env

# 3. Datenbank und Mailserver starten
docker compose up -d

# 4. Datenbankschema anlegen und Demodaten einspielen
npm run db:migrate
npm run db:seed

# 5. Entwicklungsserver starten
npm run dev
```

Die Anwendung läuft dann unter <http://localhost:3000>. Versendete E-Mails (Einladungen, Passwort-Links) erscheinen in Mailpit unter <http://localhost:8025>. Ohne `SMTP_HOST` werden E-Mails stattdessen in der Server-Konsole ausgegeben.

### Demo-Konten

Alle Demo-Konten verwenden das Passwort **`ChoiceFTM-Demo1`**.

| Rolle | E-Mail |
|---|---|
| Administrator | `admin@choiceftm.local` |
| Lehrperson | `lehrer@choiceftm.local` |
| Externer Betreuer (Rotes Kreuz) | `betreuer@choiceftm.local` |
| Schüler (Klasse 3a) | `schueler@choiceftm.local` |

Zusätzlich legt der Seed 60 Schüler in acht Klassen, zwei weitere Lehrpersonen, Modulkategorien, Anbieter und das aktive Schuljahr 2026/27 an. Der Seed läuft in Produktion nur mit `ALLOW_DEMO_SEED=true`.

---

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` / `npm start` | Produktions-Build bauen / starten |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm test` | Unit-Tests (Vitest) |
| `npm run db:migrate` | Neue Migration erstellen und anwenden (Entwicklung) |
| `npm run db:deploy` | Migrationen anwenden (Produktion/CI) |
| `npm run db:seed` | Demodaten einspielen |
| `npm run db:reset` | Datenbank zurücksetzen (löscht alle Daten!) |
| `npm run db:studio` | Prisma Studio (Datenbank im Browser ansehen) |

---

## Projektstruktur

```
prisma/
  schema.prisma          Datenbankmodell (alle Bereiche, kommentiert)
  migrations/            Versionierte SQL-Migrationen
  seed.ts                Demo- und Testdaten
src/
  app/
    (auth)/              Öffentliche Seiten: Anmeldung, Passwort vergessen/zurücksetzen
    (app)/               Geschützter Bereich mit Seitenleiste
      dashboard/         Rollenabhängige Dashboards (Admin, Lehrperson, Schüler)
      admin/…            Administrationsbereich (z. B. Benutzerverwaltung)
      profil/            Eigenes Profil, Passwort ändern
    api/health/          Statusprüfung für Monitoring
  components/
    ui/                  Designsystem: Button, Card, Badge, Table, Input, …
    layout/              App-Shell, Navigation, Logo, Theme-Umschalter
    users/               Komponenten der Benutzerverwaltung
  lib/
    auth/                Sitzungen, Passwort-Hashing, Tokens, Rechteverwaltung
    services/            Geschäftslogik (z. B. Stundenberechnung)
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

ChoiceFTM verarbeitet personenbezogene Daten von Schülerinnen und Schülern. Es werden nur die für den Betrieb notwendigen Daten gespeichert (Name, E-Mail, Klasse, Rolle, Anmeldungen, Anwesenheiten). Hinweise zu DSGVO, Protokollierung und Sicherungen stehen in [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md#sicherheit-und-datenschutz).
