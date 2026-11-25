# Roadmap

ChoiceFTM wird in sechs klar abgegrenzten Phasen entwickelt. Jede Phase ist ein eigener Branch und Pull Request (`phase-N-…`). Alle Phasen bauen auf demselben Datenmodell auf (`src/db/schema.ts`), das bereits in Phase 1 für alle Bereiche angelegt wurde.

| Phase | Inhalt | Status |
|---|---|---|
| 1 – Fundament | Architektur, Datenbankmodell, Authentifizierung, Rollen und Berechtigungen, Designsystem, Benutzerverwaltung | ✅ umgesetzt |
| 2 – Schuljahre und Module | Schuljahrverwaltung, Einstellungen (Stundenziel, Ampel-Grenzwerte, Förderstunde), Modulverwaltung, Anbieter und Betreuer, Terminverwaltung (einmalig, wöchentlich, 14-tägig, monatlich, individuell), Teilnehmerkapazitäten | ✅ umgesetzt |
| 3 – Anmeldung und Zuteilung | Anmeldezeiträume/-phasen, Modulübersicht für Schüler, Anmeldung mit Kapazitätskontrolle (First come, first served), Warteliste, manuelle Zuteilung, Liste nicht zugeteilter Schüler | geplant |
| 4 – Anwesenheit und Stunden | Anwesenheitslisten pro Termin (mobil optimiert), Ampelsystem, Teilnahmequoten, automatische Stundenberechnung, manuelle Korrekturen, vollständiges Schüler-Dashboard | geplant |
| 5 – Auswertungen und Zertifikate | Filterbare Listen, CSV-Exporte, schulweite Statistiken, Abschlussverwaltung, PDF-Zertifikate | geplant |
| 6 – Qualitätssicherung | Sicherheitstests, End-to-End-Tests, Responsive- und Performance-Optimierung, Fehlerbehebung | geplant |

## Phase 1 im Detail

- [x] Next.js-15-Projekt mit TypeScript, Tailwind, ESLint, Vitest
- [x] Hosting auf Cloudflare Workers (OpenNext), Datenbank Cloudflare D1, Dateispeicher R2 – ausgelegt auf den kostenlosen Tarif
- [x] Datenbankmodell (Drizzle) für **alle** Bereiche der Spezifikation inkl. Migration
- [x] Anmeldung mit E-Mail und Passwort (PBKDF2-SHA256 über Web Crypto), serverseitige Sitzungen, Abmelden
- [x] Passwort vergessen / zurücksetzen per E-Mail-Link, Einladungslinks für neue Konten
- [x] Schutz vor Brute-Force (Begrenzung fehlgeschlagener Versuche), keine Preisgabe existierender Konten
- [x] Rollen (Administrator, Lehrperson/Betreuer, Schüler) mit zentraler Rechtetabelle und serverseitiger Prüfung
- [x] Rollenbasierte Navigation; Bereiche späterer Phasen sind gekennzeichnet
- [x] Designsystem (Farben, Typografie, Komponenten), Hell-/Dunkelmodus, responsive App-Shell
- [x] Benutzerverwaltung: Liste mit Suche, Filtern (Rolle, Status, Klasse) und Seitenumbruch, Anlegen, Bearbeiten, Aktivieren/Deaktivieren, Passwort-Link senden
- [x] Rollenabhängige Dashboards (Grundgerüst, Schüler-Fortschritt bereits aus echten Daten)
- [x] Profilseite mit Passwortänderung
- [x] Änderungsprotokoll (Audit-Log) für wichtige Aktionen
- [x] Demodaten, CI-Workflow, Dokumentation

## Phase 2 im Detail

- [x] Schuljahre anlegen, bearbeiten, aktivieren, deaktivieren und archivieren (immer höchstens ein aktives Schuljahr)
- [x] Pro Schuljahr: Stundenziel, Wochenstunden des Stundenmodells, Ampel-Grenzwerte, ob die Förderstunde zum Ziel zählt, Zuteilungsmodus, Warteliste, Selbstabmeldung
- [x] Individuelle Stundenziele je Schüler mit Begründung (in der Benutzerverwaltung)
- [x] Einstellungen: Anbieter (intern/extern mit Kontakt) und Modulkategorien mit Farbe
- [x] Modulverwaltung: Administratoren sehen und bearbeiten alle Module, Lehrpersonen nur die, die sie betreuen. Von Lehrpersonen angelegte Module starten als Entwurf
- [x] Mehrere Betreuer pro Modul mit hauptverantwortlicher Person, Hinweis bei zu wenig Betreuung (1 je 12 Schüler)
- [x] Kapazitäten: Minimum 6 (Ausnahme nur durch Administrator), Maximum, Erfolgskriterium (Mindestanwesenheit)
- [x] Terminmodelle einmalig, wöchentlich, alle zwei Wochen, monatlich, individuell. Termine werden automatisch erzeugt (max. 60), der Gesamtumfang ergibt sich aus der Summe der nicht abgesagten Termine
- [x] Termine einzeln hinzufügen, absagen, wieder aufnehmen und löschen. Änderungen am Terminmodell erzeugen die Termine neu, solange keine Anwesenheit erfasst ist
- [x] Modulliste mit Suche und Filtern (Schuljahr, Kategorie, Status), Moduldetailseite, Terminübersicht (kommende/vergangene Termine)
- [x] Zeitzone Europe/Berlin für Eingabe und Anzeige, Speicherung in UTC (auch über die Zeitumstellung hinweg korrekt)
- [x] Demo-Module mit Terminen im Seed, Unit-Tests für Terminerzeugung und Validierung

## Offene Punkte für spätere Phasen

- CSV-Import von Schülerlisten (Phase 2 oder 5)
- SSO-Anbindung (OIDC/SAML) – das Datenmodell (`AuthAccount`) ist vorbereitet
- Login-Begrenzung zusätzlich über Cloudflare-Regel oder D1 statt nur im Arbeitsspeicher
- Automatisches Deployment bei Merge (benötigt Cloudflare-API-Token als GitHub-Secret)
- Optionale E-Mail-Verifizierung bei Änderung der Adresse (Feld `emailVerifiedAt` vorhanden)
