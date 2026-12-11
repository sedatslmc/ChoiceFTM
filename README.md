# ChoiceFTM

Digitale Verwaltung schulischer Wahlmodule: Module anbieten, Schüler anmelden, Anwesenheit erfassen, Stunden und Quoten berechnen, Zertifikate ausstellen.

**Live:** https://choiceftm.matura-archive.workers.dev

## Funktionen

- **Drei Rollen:** Administrator, Lehrperson, Schüler, jeweils mit eigenem Dashboard
- **Schuljahre** mit Stundenziel (Standard 175 h) und zwei Semestern; ältere Jahre bleiben als Historie
- **Selbstregistrierung** für Schüler mit der Schul-E-Mail (vorname.nachname@student.htldornbirn.at); Klasse per Auswahlliste
- **Module** mit eindeutiger Nummer, Lehrperson oder externem Partner, Ort, Kontakt, Kosten, 6 bis 36 Plätzen; Termine einmalig, wöchentlich oder an individuellen Daten
- **Anmeldung** pro Semester, grundsätzlich jederzeit, optional mit Zeitraum der Lehrperson, mit automatischer Platzprüfung
- **Lehrpersonen** verwalten ihre Module selbst (auch mit 2. Lehrperson), tragen Schüler ein und sehen bei laufendem Termin automatisch die **Live-Ansicht** zur Anwesenheit
- **Anwesenheit** je Termin: Anwesend oder Abwesend
- **Stundenberechnung:** absolvierte und offene Stunden, Anwesenheitsquote, Ampel (grün ab 80 %, gelb ab 60 %, rot darunter)
- **Zertifikate** als PDF für Module mit mindestens 80 % Anwesenheit, **Kurzbestätigungen** über besuchte Stunden (je Modul und Schuljahr) im eigenen Reiter
- **Modulwahl mit Suche und Filtern**: Kategorie (z. B. Nachhilfe), Lehrkraft, Termin am Datum, Dauer, Freitext
- **CSV-Exporte:** Module, Teilnehmer, Stunden je Schüler, nicht zugeteilte Schüler, erfolgreiche Module, Anwesenheit

Aufbau, Rollen, Datenbankdiagramm und Abläufe: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md)

## Technik

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · Drizzle ORM · Cloudflare Workers + D1 · pdf-lib

Eine einzige App, sechs Tabellen, keine Hintergrundjobs.

## Lokal starten

```bash
npm install
npm run db:setup      # lokale D1-Datenbank mit Demodaten
npm run preview       # baut und startet im Cloudflare-Laufzeitsystem (http://localhost:8787)
```

Demo-Konten (Passwort `ChoiceFTM-Demo1`):

| Rolle | E-Mail |
|---|---|
| Administrator | admin@choiceftm.local |
| Lehrperson | lehrer@choiceftm.local |
| Schüler | schueler@choiceftm.local |

## Prüfen

```bash
npm run lint && npm run typecheck && npm test   # Unit- und Datenbanktests
npm run test:e2e                                # Durchklick-Tests gegen wrangler dev
npm run test:sim                                # Simulation eines Schuljahres (260 Schüler, ~40 Module, ca. 8 Min.)
```

## Deployment

Automatisch über Cloudflare Workers Builds bei jedem Merge auf `main`. Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
