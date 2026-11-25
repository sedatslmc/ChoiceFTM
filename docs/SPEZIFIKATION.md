# ChoiceFTM – Spezifikation

## Digitale Verwaltungsplattform für schulische Wahlmodule

> Verbindliche funktionale Grundlage des Projekts. Änderungen an den Kernprozessen bitte im Team abstimmen.

### 1. Projektübersicht und Grundidee

**ChoiceFTM** ist eine webbasierte Verwaltungssoftware zur zentralen Organisation, Verwaltung und Dokumentation von schulischen Wahlmodulen.

Die Plattform soll den gesamten Prozess eines Schuljahres abbilden: Administratoren verwalten Schuljahre, Module und Anmeldezeiträume. Lehrpersonen und externe Betreuer erstellen und organisieren ihre Module und kontrollieren die Anwesenheit. Schülerinnen und Schüler können sich innerhalb eines festgelegten Zeitraums für Module anmelden und jederzeit ihren persönlichen Fortschritt einsehen.

Das zentrale Ziel ist, dass alle Schülerinnen und Schüler im Laufe eines Schuljahres ihre vorgeschriebenen **175 Stunden** durch die Teilnahme an Wahlmodulen und gegebenenfalls weiteren anrechenbaren Angeboten erfüllen.

Die bisherige Organisation soll dadurch möglichst vollständig digitalisiert und an einem zentralen Ort zusammengeführt werden.

**Grundprinzip:** Eine Plattform, drei Benutzergruppen, ein gemeinsames System und eine zentrale Datenbasis.

---

### 2. Das Stundenmodell

Für jeden Schüler gilt grundsätzlich ein jährliches Stundensoll von 175 Stunden. Das entspricht ungefähr fünf Stunden pro Schulwoche über das Schuljahr hinweg.

| Bereich | Wochenstunden |
|---|---:|
| Fix reservierte Förderstunde (z. B. Skills Up, SuS helfen SuS, Lernwerkstatt) | 1 Stunde |
| Wahlmodulblock 1 | 2 Stunden |
| Wahlmodulblock 2 | 2 Stunden |
| **Gesamt** | **5 Stunden** |

- Die Plattform berücksichtigt diese Aufteilung als organisatorisches Grundmodell.
- Das jährliche Stundenziel ist durch Administratoren anpassbar (Standard: 175 Stunden). Individuelle Abweichungen für einzelne Schüler sind möglich.
- Die Plattform dokumentiert nachvollziehbar, welche Stunden tatsächlich besucht wurden, nicht nur die gebuchten.
- Die anrechenbaren Stunden werden automatisch anhand der Anwesenheitsdaten berechnet.
- Die 175 Stunden sind ein Jahresziel; Überschreiten ist erlaubt.
- Die Förderstunde ist ein eigener Bereich. Ob sie auf das Jahresziel angerechnet wird, ist zentral konfigurierbar.

---

### 3. Modulverwaltung

Ein Modul ist ein Kurs, eine Aktivität oder ein sonstiges Angebot, für das sich Schülerinnen und Schüler anmelden können – schulintern oder extern (z. B. Sport, Kreatives, Technik/Naturwissenschaft, Sprachen, Lern- und Förderangebote, Erste-Hilfe-Kurse mit dem Roten Kreuz, Workshops externer Institutionen und Unternehmen). Externe Organisationen und Partner können Anbieter bzw. Betreuer sein.

#### Daten eines Moduls

| Feld | Beschreibung |
|---|---|
| Modul-ID | Eindeutige, automatisch generierte Nummer |
| Titel | Name des Moduls |
| Beschreibung | Inhalt des Angebots |
| Kategorie | z. B. Sport, Technik, Kreativität, Soziales |
| Anbieter | Schulintern oder extern |
| Betreuer | Eine oder mehrere verantwortliche Personen |
| Dauer | Gesamtumfang in Stunden |
| Startdatum / Enddatum | Beginn und ggf. Ende |
| Terminmodell | Einmalig, wöchentlich, monatlich oder individuell |
| Termine | Konkrete Termine bzw. Einheiten |
| Stunden pro Termin | Dauer einer Einheit |
| Ort | Raum, Gebäude oder externer Ort |
| Teilnehmerminimum / -maximum | Individuell festlegbar |
| Kontakt | Für Rückfragen |
| Kostenbeitrag | Optional |
| Anmeldestatus | Offen, geschlossen oder inaktiv |

#### Teilnehmerbegrenzung

Richtwerte: mindestens 6, höchstens 36 Teilnehmer, ideal 12–18, etwa eine Lehrperson pro zwölf Schüler. Die Werte sind flexibel: Modulverantwortliche legen die Kapazität selbst fest (z. B. Sport 12, Kreativworkshop 18, großer Workshop 36, mit zwei Lehrpersonen entsprechend mehr). Die Grenzen werden bei der Anmeldung automatisch berücksichtigt. Mindestteilnehmerzahl 6 gilt standardmäßig; Ausnahmen lassen Administratoren zu.

#### Flexible Moduldauer

1. Einmalige Veranstaltung (z. B. Erste-Hilfe-Kurs an einem Tag)
2. Wöchentliches Modul (z. B. jeden Dienstag zwei Stunden)
3. Anderes Intervall (z. B. alle zwei Wochen)
4. Individuelle, frei definierbare Termine
5. Zeitlich begrenztes Modul (z. B. Workshop über vier Wochen)

Jedes Modul speichert seine konkreten Termine und deren Dauer.

---

### 4. Benutzergruppen und Rechteverwaltung

#### A. Administratoren

Zugriff auf das gesamte System.

- **Schuljahrverwaltung:** Schuljahr erstellen, aktivieren/deaktivieren, archivieren; Stundenanforderungen festlegen; individuelle Anforderungen einzelner Schüler anpassen.
- **Anmeldeverwaltung:** Anmeldezeitraum festlegen, Anmeldung freischalten/schließen, Anmeldephasen verwalten, Anmeldestatus überwachen, Schüler manuell zuordnen, nicht zugeteilte Schüler identifizieren.
- **Modulverwaltung:** alle Module einsehen, erstellen, bearbeiten, löschen, deaktivieren; Betreuer zuordnen; Teilnehmergrenzen kontrollieren.
- **Benutzerverwaltung:** Schüler, Lehrpersonen und Betreuer verwalten; Rollen zuweisen; Konten aktivieren/deaktivieren.
- **Auswertungen:** schulweite Statistiken, Gesamtübersicht, Teilnahme und Stundenfortschritt, CSV-Exporte, Zertifikate.

#### B. Lehrpersonen und Betreuer

Verwalten ihre eigenen Module über eine einfache, übersichtliche Oberfläche.

- **Eigene Module:** erstellen, bearbeiten, Termine und Stunden anpassen, Teilnehmermaximum, Beschreibung und Ort ändern, Teilnehmerliste einsehen.
- **Teilnehmerverwaltung:** angemeldete Schüler mit Namen und Klassen, Teilnehmerzahlen und freie Plätze, Anwesenheit pro Termin, Teilnahmeverlauf einzelner Schüler.
- **Anwesenheitskontrolle:** Für jeden Termin eine Anwesenheitsliste mit den Status *Anwesend*, *Abwesend*, *Entschuldigt*. Das System berechnet die Teilnahmequote pro Modul und zeigt ein Ampelsystem:
  - **Grün:** mindestens 80 %
  - **Gelb:** 60 % bis unter 80 %
  - **Rot:** unter 60 %
  - **Grau:** noch zu wenige Termine für eine aussagekräftige Bewertung

  Die Grenzwerte sind durch Administratoren anpassbar.

#### C. Schülerinnen und Schüler

Besonders einfache, intuitive Oberfläche. Auf einen Blick: angebotene Module, eigene Anmeldungen, gesammelte und fehlende Stunden, Fortschritt, Erfüllung des Solls.

**Persönliches Dashboard** mit Stundenziel, absolvierten und offenen Stunden, Fortschritt in Prozent (Fortschrittsbalken), angemeldeten Modulen, kommenden Terminen und Teilnahmestatus. Beispiel: Ziel 175 h, absolviert 112 h, offen 63 h, Fortschritt 64 %. Die Daten aktualisieren sich automatisch anhand bestätigter Anwesenheiten.

**Modulübersicht und Anmeldung:** Während des Anmeldezeitraums alle verfügbaren Module mit Titel, Beschreibung, Betreuer, Terminen, Dauer, Ort, freien Plätzen und Kostenbeitrag. Anmeldungen sind verbindlich. Bei voller Kapazität keine weiteren regulären Anmeldungen; optional Warteliste. Nach der Anmeldephase sind Zuteilungen verbindlich; Änderungen nur durch Administratoren.

---

### 5. Anmelde- und Zuteilungsprozess

1. Administrator erstellt das Schuljahr und hinterlegt das Stundenziel.
2. Lehrpersonen und Betreuer legen Module an.
3. Administrator überprüft die Angebote.
4. Administrator legt den Anmeldezeitraum fest.
5. Anmeldung wird freigeschaltet.
6. Schüler melden sich an.
7. System kontrolliert die verfügbaren Plätze.
8. Nach Fristende wird die Anmeldung geschlossen.
9. Administratoren identifizieren nicht zugeteilte Schüler und verteilen manuell nach.

Status: *Noch nicht angemeldet*, *Angemeldet*, *Zugeordnet*, *Auf Warteliste*, *Nicht zugeteilt*, *Abgemeldet* (bei Berechtigung).

Nach der Anmeldephase muss eine Liste aller Schüler abrufbar sein, die noch keinem ausreichenden Modulangebot zugeteilt sind. Die Zuteilungslogik ist konfigurierbar; Standard ist „First come, first served“ mit Kapazitätskontrolle und optionaler Warteliste.

---

### 6. Stundenberechnung und Teilnahmeverwaltung

Jeder Schüler hat pro Schuljahr ein individuelles Stundensoll. Unterschieden werden:

- **Geplante Stunden:** Umfang der angemeldeten Module
- **Absolvierte Stunden:** durch Anwesenheit bestätigt
- **Offene Stunden:** Ziel minus anrechenbare Stunden
- **Überschüssige Stunden:** absolvierte Stunden über dem Ziel

Beispiel: Basketball 40 h, Programmieren 60 h, Erste Hilfe 8 h = 108 h geplant. Erst die erfassten Anwesenheiten machen daraus anrechenbare Stunden. Die Berechnung muss auch bei einmaligen und unregelmäßigen Modulen funktionieren. Manuelle Korrekturen durch berechtigte Personen werden mit Zeitstempel und Benutzerkennung dokumentiert.

---

### 7. Abschluss und Zertifikate

Keine Schulnoten; bewertet wird nur Teilnahme bzw. erfolgreicher Abschluss: *Erfolgreich teilgenommen*, *Nicht erfolgreich abgeschlossen*, *Noch offen*. Das Erfolgskriterium ist pro Modul festlegbar (Standard: 80 % Anwesenheit); die Lehrperson kann den Abschluss zusätzlich bestätigen.

Für erfolgreich abgeschlossene Module werden automatisch Zertifikate erstellt: Schülername, Modulbezeichnung, verantwortliche Lehrperson bzw. Institution, Datum/Zeitraum, Ausstellungsdatum, optional Stundenumfang, Schullogo und Unterschriftsfeld. Als PDF generiert, digital bereitgestellt und druckbar. Administratoren erhalten eine Übersicht aller erfolgreich absolvierten Module pro Schüler.

---

### 8. Auswertungen und Datenexport

Alle relevanten Listen sind filterbar und als CSV exportierbar (Exporte berücksichtigen die aktiven Filter):

1. Modulliste
2. Teilnehmerliste pro Modul
3. Stundenübersicht pro Schüler
4. Nicht zugeteilte Schüler
5. Erfolgreich absolvierte Module (für Zertifikate)
6. Anwesenheitsauswertung (Teilnahmequoten pro Modul)
7. Schulweite Auswertung (Module, Teilnehmer, Stunden, offene Kapazitäten)

Filter nach Schuljahr, Klasse, Modul, Betreuer und Status.

---

### 9. Design und Benutzeroberfläche

Modern, professionell, wie ein hochwertiges SaaS-Produkt: minimalistisch, klare Hierarchie, übersichtliche Dashboards, einheitliche Gestaltung, intuitive Navigation, gut lesbare Typografie, dezente Animationen, hochwertige Tabellen, Karten und Diagramme, sinnvolle Statusfarben. Jede Benutzergruppe erhält ein eigenes Dashboard.

Vollständig responsive (Desktop, Tablet, Smartphone); insbesondere die Anwesenheitskontrolle muss auf dem Smartphone gut bedienbar sein. Keine Installation nötig, alles im Browser.

---

### 10. Technische Anforderungen und Sicherheit

- **Authentifizierung:** E-Mail und Passwort, sicheres Hashing, Passwort-Zurücksetzung, optional E-Mail-Verifizierung, Vorbereitung für Single Sign-on (OpenID Connect oder SAML).
- **Berechtigungen und Sicherheit:** rollenbasiert, serverseitig geprüft; Schüler sehen nur eigene Daten, Lehrpersonen verwalten nur eigene Module, Administratoren haben schulweite Rechte; sichere Sitzungen, Schutz vor gängigen Web-Schwachstellen, regelmäßige Sicherungen, Protokollierung wichtiger Änderungen.
- **DSGVO:** nur betriebsnotwendige personenbezogene Daten.
- **Performance:** schnelle Ladezeiten, effiziente Abfragen, große Teilnehmerlisten, keine unnötigen Seitenneuladungen, schnelle Filter und Suche, optimierte mobile Bedienung.

---

### 11. Datenbank und grundlegende Systemstruktur

Relationale Datenbank mit den Bereichen Benutzer, Schüler, Schuljahre, Module, Modultermine, Anmeldungen, Anwesenheiten, Teilnahmeabschlüsse und Zertifikate. Mehrere Schuljahre parallel bzw. nacheinander; historische Daten bleiben erhalten. Umsetzung: siehe `prisma/schema.prisma` und [ARCHITEKTUR.md](ARCHITEKTUR.md).

---

### 12. Hauptbereiche der Anwendung

Die Navigation richtet sich nach der Rolle; nicht benötigte Funktionen erscheinen nicht.

- **Administrator:** Dashboard, Schuljahre, Module, Schülerverwaltung, Lehrpersonen und Betreuer, Anmeldungen und Zuteilung, Anwesenheit und Stunden, Auswertungen, Zertifikate, Einstellungen
- **Lehrperson / Betreuer:** Dashboard, Meine Module, Teilnehmer, Anwesenheit, Termine, Auswertungen meiner Module
- **Schüler:** Mein Dashboard, Module entdecken, Meine Anmeldungen, Meine Stunden, Meine Teilnahme und Zertifikate, Mein Profil

---

## Entwicklungsziele (Master-Prompt, gekürzt)

1. Vollständige Anwendung, kein UI-Mockup
2. Funktionierende relationale Datenbank
3. Vollständiges Authentifizierungs- und Rollensystem
4. Drei Rollen: Administrator, Lehrperson/Betreuer, Schüler
5. Modulverwaltung mit individuellen Teilnehmergrenzen und flexiblen Terminmodellen
6. Zeitlich begrenzte Anmeldung mit Kapazitätskontrolle und Zuteilung
7. Automatische Anwesenheits- und Stundenberechnung
8. Schüler-Dashboard mit Fortschritt zum Jahresziel (Standard 175 h)
9. Modul- und Anwesenheitsverwaltung für Lehrpersonen
10. Schulweite Verwaltung und Auswertung für Administratoren
11. CSV-Exporte und PDF-Zertifikate
12. Responsive für Desktop, Tablet und Smartphone

Daten müssen tatsächlich gespeichert und abgerufen werden: Eine neue Anmeldung erscheint sofort im Schüler-Dashboard und in der Teilnehmerliste des Betreuers. Testdaten und Demo-Benutzer sind in der Entwicklung erlaubt. Bei nicht spezifizierten Details werden nachvollziehbare technische Entscheidungen getroffen, ohne die Kernprozesse zu verändern.

Die Umsetzung erfolgt in sechs Phasen, siehe [ROADMAP.md](ROADMAP.md).
