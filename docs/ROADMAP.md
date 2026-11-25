# Roadmap

ChoiceFTM wird in sechs klar abgegrenzten Phasen entwickelt. Jede Phase ist ein eigener Branch und Pull Request (`phase-N-…`). Alle Phasen bauen auf demselben Datenmodell auf (`src/db/schema.ts`), das bereits in Phase 1 für alle Bereiche angelegt wurde.

| Phase | Inhalt | Status |
|---|---|---|
| 1 – Fundament | Architektur, Datenbankmodell, Authentifizierung, Rollen und Berechtigungen, Designsystem, Benutzerverwaltung | ✅ umgesetzt |
| 2 – Schuljahre und Module | Schuljahrverwaltung, Einstellungen (Stundenziel, Ampel-Grenzwerte, Förderstunde), Modulverwaltung, Anbieter und Betreuer, Terminverwaltung (einmalig, wöchentlich, 14-tägig, monatlich, individuell), Teilnehmerkapazitäten | ✅ umgesetzt |
| 3 – Anmeldung und Zuteilung | Anmeldezeiträume/-phasen, Modulübersicht für Schüler, Anmeldung mit Kapazitätskontrolle (First come, first served), Warteliste, manuelle Zuteilung, Liste nicht zugeteilter Schüler | ✅ umgesetzt |
| 4 – Anwesenheit und Stunden | Anwesenheitslisten pro Termin (mobil optimiert), Ampelsystem, Teilnahmequoten, automatische Stundenberechnung, manuelle Korrekturen, vollständiges Schüler-Dashboard | ✅ umgesetzt |
| 5 – Auswertungen und Zertifikate | Filterbare Listen, CSV-Exporte, schulweite Statistiken, Abschlussverwaltung, PDF-Zertifikate | ✅ umgesetzt |
| 6 – Qualitätssicherung | Sicherheitstests, End-to-End-Tests, Responsive- und Performance-Optimierung, Fehlerbehebung | ✅ umgesetzt |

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

## Phase 3 im Detail

- [x] Anmeldephasen pro Schuljahr (Beginn/Ende mit Uhrzeit), öffnen und schließen automatisch; Administration kann sofort freischalten, vorzeitig schließen und wieder öffnen
- [x] „Module entdecken“ für Schüler: Suche, Filter (Kategorie, Art, nur freie Plätze), Karten mit Umfang, Ort, Betreuung, freien Plätzen und Kostenbeitrag; Detailseite mit allen Terminen
- [x] Verbindliche Anmeldung mit Bestätigung. First come, first served: Platz wird sofort vergeben, Kapazität wird atomar in der Datenbank geprüft (keine Überbuchung bei gleichzeitigen Anmeldungen); bei voller Kapazität Warteliste (falls aktiviert)
- [x] Zuteilungsmodus „Zuteilung durch Administration“: Anmeldungen werden gesammelt und per Knopfdruck nach Anmeldezeit vergeben
- [x] Schutz vor Terminüberschneidungen mit bereits gewählten Modulen
- [x] Selbstabmeldung nur, wenn im Schuljahr erlaubt und die Phase offen ist; Warteliste kann immer verlassen werden. Frei gewordene Plätze rücken automatisch von der Warteliste nach
- [x] „Meine Anmeldungen“ mit geplanten Stunden im Verhältnis zum Jahresziel; Schüler-Dashboard mit Modulen und kommenden Terminen
- [x] Administration: Belegungsübersicht aller Module, Statistik, Teilnehmerlisten mit Statusänderung, Schüler direkt zuordnen (auch über Kapazität, mit Warnung), freie Plätze vergeben, offene Anmeldungen nach Fristende als „nicht zugeteilt“ abschließen
- [x] Liste „Nicht ausreichend zugeteilt“: Schüler, deren zugeordnete Module das Stundenziel nicht abdecken, mit Filter und Zuordnen direkt aus der Liste
- [x] Lehrpersonen: Teilnehmerübersicht und -listen ihrer Module (nur lesend), Dashboard mit Modulen und nächsten Terminen
- [x] Demo-Anmeldephase und Beispielanmeldungen im Seed, Unit-Tests für die Zuteilungsregeln

## Phase 4 im Detail

- [x] Anwesenheitserfassung pro Termin für Lehrpersonen und Administration, mobil optimiert: große Schaltflächen Anwesend/Abwesend/Entschuldigt, „Alle übrigen anwesend“, Speichern-Leiste bleibt sichtbar. Erfassung ab 15 Minuten vor Beginn, nachträgliche Änderungen jederzeit (Audit-Log)
- [x] Seite „Anwesenheit“ mit den heutigen Terminen und allen offenen Listen (vergangene Termine, bei denen noch nicht alle Teilnehmer erfasst sind); Zähler im Lehrer-Dashboard
- [x] Anwesenheitsmatrix je Modul (Schüler × Termine) mit Quote, Ampel und angerechneten Stunden pro Schüler sowie Modulquote
- [x] Automatische Stundenberechnung: „Anwesend“ zählt die volle Termindauer, „Abwesend“ und „Entschuldigt“ zählen 0 Minuten
- [x] Teilnahmequote = anwesend ÷ (anwesend + abwesend); entschuldigte Termine zählen nicht. Ampel nach den Grenzwerten des Schuljahres, grau solange zu wenige Termine erfasst sind
- [x] Stundenkonto „Meine Stunden“ für Schüler: Fortschritt zum Jahresziel, je Modul Quote, Ampel und Terminverlauf, Korrekturen
- [x] Administration: „Anwesenheit & Stunden“ mit allen Stundenkonten (Suche, Klasse, Stand), Detailseite je Schüler mit manuellen Korrekturen (± Stunden mit Begründung, Benutzer und Zeitstempel)
- [x] Demo-Anwesenheiten im Seed, Unit-Tests für Quoten, Ampel und Stundenanrechnung

## Phase 5 im Detail

- [x] Abschluss je Modul („Erfolgreich teilgenommen“, „Nicht erfolgreich abgeschlossen“, „Noch offen“): Vorschlag aus der Anwesenheit nach dem Erfolgskriterium des Moduls, sobald alle Termine erfasst sind; Lehrperson oder Administration bestätigt einzeln oder übernimmt alle Vorschläge
- [x] PDF-Zertifikate für erfolgreich abgeschlossene Module: Schülername, Modul, Schuljahr, Zeitraum, Betreuung bzw. externe Institution, besuchte Stunden (abschaltbar), Ausstellungsdatum, Zertifikatsnummer, Ort/Datum und Unterschriftsfeld. Schulname, Ort und Unterschriftsbeschriftung unter Einstellungen
- [x] Zertifikate werden beim Abruf erzeugt (pdf-lib, Standardschriften) und nicht gespeichert, dadurch ist kein R2-Speicher nötig
- [x] Administration: „Zertifikate“ mit allen erfolgreich absolvierten Modulen pro Schüler, Filter nach Schuljahr, Klasse, Modul und Name
- [x] Schüler: „Teilnahme & Zertifikate“ mit allen Abschlüssen und PDF-Download
- [x] „Auswertungen“ (Administration schulweit, Lehrpersonen für ihre Module): Kennzahlen, Belegung, freie Plätze, Teilnahmequote mit Ampel, besuchte Stunden und Abschlüsse je Modul; Filter nach Schuljahr, Betreuer, Kategorie und Status
- [x] CSV-Exporte (Semikolon, UTF-8, für Excel) mit den aktiven Filtern: Modulliste, Teilnehmerliste pro Modul, Stundenübersicht pro Schüler, nicht zugeteilte Schüler, erfolgreich absolvierte Module, Anwesenheitsauswertung, schulweite Auswertung. Schutz vor Formel-Injection, jeder Export wird protokolliert
- [x] Demo-Abschlüsse und -Zertifikate im Seed, Unit-Tests für Abschlussregeln, CSV und PDF

## Phase 6 im Detail

- [x] End-to-End-Tests mit Playwright (`npm run test:e2e`) gegen den gebauten Worker in `wrangler dev`: alle Hauptseiten je Rolle (Desktop und Smartphone, ohne seitliches Scrollen und ohne Laufzeitfehler), Kernabläufe (Anwesenheit, Stundenkorrektur, Abschluss mit Zertifikat, PDF, CSV) und Berechtigungen; läuft in der CI bei jedem Pull Request
- [x] Login-Begrenzung in D1 statt im Arbeitsspeicher, damit sie über alle Worker-Instanzen hinweg gilt (Schlüssel gehasht, abgelaufene Einträge werden aufgeräumt)
- [x] Content-Security-Policy im Produktivbetrieb, zusätzlich zu den bestehenden Sicherheits-Headern
- [x] Überprüfung aller Server Actions auf Berechtigungsprüfung; eine nicht benötigte, öffentlich aufrufbare Hilfsfunktion entfernt
- [x] Fehlerseiten für unerwartete Fehler (innerhalb der App mit „Erneut versuchen“ und Fehlerkennung, globale Rückfallseite)
- [x] Korrelierte Unterabfragen über `col()` korrigiert (Phase 4), Indizes für alle häufigen Abfragen geprüft

## Offene Punkte für spätere Phasen

- CSV-Import von Schülerlisten
- Sporadischer Hydration-Hinweis (React #418) nur im gebauten Worker: sichtbarer Inhalt identisch, React rendert neu; Ursache noch offen (die E2E-Tests vermerken ihn als Hinweis)
- Schullogo auf dem Zertifikat (braucht einen Dateispeicher, z. B. R2)
- SSO-Anbindung (OIDC/SAML) – das Datenmodell (`AuthAccount`) ist vorbereitet
- Optionale E-Mail-Verifizierung bei Änderung der Adresse (Feld `emailVerifiedAt` vorhanden)
