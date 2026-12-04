# ChoiceFTM

Digitale Verwaltung schulischer Wahlmodule: Module anbieten, Schüler anmelden, Anwesenheit erfassen, Stunden und Quoten berechnen, Zertifikate ausstellen.

**Live:** https://choiceftm.matura-archive.workers.dev

## Funktionen

- **Drei Rollen:** Administrator, Lehrperson, Schüler, jeweils mit eigenem Dashboard
- **Schuljahre** mit Stundenziel (Standard 175 h) und Anmeldezeitraum; ältere Jahre bleiben als Historie
- **Module** mit eindeutiger Nummer, Lehrperson oder externem Partner, Ort, Kontakt, Kosten, 6 bis 36 Plätzen; Termine einmalig, wöchentlich oder an individuellen Daten
- **Anmeldung** im Anmeldezeitraum mit automatischer Platzprüfung; danach ändert nur der Administrator
- **Anwesenheit** je Termin: Anwesend oder Abwesend
- **Stundenberechnung:** absolvierte und offene Stunden, Anwesenheitsquote, Ampel (grün ab 80 %, gelb ab 60 %, rot darunter)
- **Zertifikate** als PDF für Module mit mindestens 80 % Anwesenheit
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
```

## Deployment

Automatisch über Cloudflare Workers Builds bei jedem Merge auf `main`. Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
