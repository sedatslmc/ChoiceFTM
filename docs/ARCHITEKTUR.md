# ChoiceFTM – Aufbau und Abläufe

Diese Unterlage erklärt die App so, dass sie sich in einer Präsentation zeigen lässt: Aufbau, Rollen, Datenbank, Anmeldung, Anwesenheit und die Stundenberechnung.

## 1. Aufbau der Anwendung

Eine einzige Next.js-Anwendung, die als Cloudflare Worker läuft. Keine Microservices, keine Hintergrundjobs.

```mermaid
flowchart LR
  B[Browser<br/>Admin · Lehrperson · Schüler] -->|HTTPS| W[Cloudflare Worker<br/>Next.js App Router]
  W -->|SQL| D[(Cloudflare D1<br/>6 Tabellen, EU)]
  W -->|PDF beim Abruf| B
  W -->|CSV beim Abruf| B
```

| Ordner | Inhalt |
|---|---|
| `src/app/(auth)` | Login und Ersteinrichtung |
| `src/app/(app)` | Alle Seiten nach dem Login: Übersicht (je Rolle), Module, Personen, Schuljahr, Profil |
| `src/app/api` | CSV-Exporte, PDF-Zertifikate und Kurzbestätigungen, Health-Check |
| `src/server` | Server Actions: alles, was Daten ändert (Formulare und Knöpfe) |
| `src/lib/rules.ts` | **Alle Rechenregeln** an einer Stelle (Stunden, Quote, Ampel, Semester, Anmeldung, Live-Termin, Termine) |
| `src/lib/data.ts` | Lesende Datenbankabfragen (Summen rechnet die Datenbank) |
| `src/lib/auth` | Passwort-Hashing, signiertes Login-Cookie, Rollen |
| `src/db` | Datenbankschema (Drizzle) und automatische Migration |
| `src/components` | Oberflächenbausteine (Karten, Tabellen, Ampel-Badges …) |

**Technik:** Next.js 15, React 19, TypeScript, Tailwind CSS, Drizzle ORM, Cloudflare Workers + D1, pdf-lib für Zertifikate. Alles im kostenlosen Cloudflare-Tarif.

## 2. Rollen und Rechte

| | Administrator | Lehrperson | Schüler |
|---|:-:|:-:|:-:|
| Schuljahre, Stundenziel, Semesterbeginn | ✓ | | |
| Konto anlegen | alle Rollen | | selbst registrieren mit Schul-E-Mail |
| Personen ändern, deaktivieren, Passwort zurücksetzen | ✓ | | |
| Module anlegen und bearbeiten | alle | eigene (ist selbst zuständig, optional 2. Lehrperson) | |
| Anmeldezeitraum eines Moduls festlegen | alle | eigene | |
| Modul fürs 2. Semester übernehmen | alle | eigene | |
| Termine hinzufügen und löschen | alle | eigene | |
| Teilnehmerlisten und Quoten sehen | alle | eigene Module | |
| Anwesenheit erfassen (Live-Ansicht) | alle | eigene Module | |
| Schüler ein- und austragen | jederzeit | eigene Module, jederzeit | sich selbst, solange die Anmeldung offen ist |
| Modulangebot ansehen | ✓ | eigene | ✓ |
| Eigene Stunden, Quote, Zertifikate | | | ✓ |
| Dashboard | Gesamtüberblick | eigene Module | eigener Fortschritt |
| CSV-Exporte | alle 6 | Teilnehmer und Anwesenheit eigener Module | |

Jede Seite, Server Action und API-Route prüft die Rolle **auf dem Server** (`requireUser` / `assertUser`). Die Navigation zeigt jeder Rolle nur ihre Bereiche.

**Login:** E-Mail und Passwort (PBKDF2-SHA256). Das Login-Cookie enthält Benutzer-ID und Ablaufzeit und ist mit einem geheimen Schlüssel des Benutzers signiert (`login_key`). Wird der Schlüssel erneuert (Passwortänderung, Deaktivierung, Rollenwechsel), sind alle alten Logins sofort ungültig. Nach 5 Fehlversuchen ist das Konto 15 Minuten gesperrt. Single Sign-on (z. B. Microsoft-Schulkonto) lässt sich später ergänzen, indem der Anbieter nach erfolgreicher Prüfung ebenfalls `startLogin(user)` aufruft.

**Selbstregistrierung:** Schüler erstellen ihr Konto unter `/registrieren` selbst, nur mit einer Adresse der Form `vorname.nachname@student.htldornbirn.at` (Vor- und Nachname werden aus der Adresse übernommen) und einem eigenen Passwort. Die Klasse wählen sie aus einer Liste, die die Administration beim Schuljahr hinterlegt (Freitext ist nicht möglich, weil es keine Verbindung zum Schulserver gibt). Niemand muss Schüler einzeln einladen. Für den Prototyp wird die Adresse nicht per E-Mail bestätigt; ein Einmal-Code per E-Mail oder der Microsoft-Login wären der nächste Schritt.

## 3. Datenbank

Sechs Tabellen, einfache Beziehungen. Vergangene Schuljahre bleiben vollständig erhalten.

```mermaid
erDiagram
  users ||--o{ modules : "verantwortet (Lehrperson)"
  school_years ||--o{ modules : "enthält"
  modules ||--o{ sessions : "hat Termine"
  users ||--o{ enrollments : "meldet sich an (Schüler)"
  modules ||--o{ enrollments : "hat Teilnehmer"
  sessions ||--o{ attendances : "Anwesenheit je Termin"
  users ||--o{ attendances : "war da / nicht da"

  users {
    text id PK
    text email UK
    text first_name
    text last_name
    text role "ADMIN | TEACHER | STUDENT"
    text class_name "nur Schüler"
    text password_hash
    text login_key "signiert das Login-Cookie"
    int failed_logins
    int locked_until
    bool active
  }
  school_years {
    text id PK
    text name UK "z. B. 2026/27"
    text start_date
    text end_date
    int target_hours "Standard 175"
    text semester2_start "Beginn 2. Semester, leer = Jahresmitte"
    text classes "Klassen zur Auswahl, eine pro Zeile"
    bool active "genau eines aktiv"
  }
  modules {
    text id PK
    int number UK "lesbare Modul-ID"
    text school_year_id FK
    text teacher_id FK "zuständige Lehrperson"
    text co_teacher_id FK "optionale 2. Lehrperson"
    text title
    text category "NACHHILFE, GESUNDHEIT, SPORT …"
    text description
    text partner "externer Anbieter, optional"
    text contact
    text location
    text start_date
    text end_date
    text schedule "ONCE | WEEKLY | CUSTOM"
    int min_participants "Standard 6"
    int max_participants "Standard 36"
    int cost_cents "optional"
    int registration_start "optional, sonst jederzeit"
    int registration_end "optional"
  }
  sessions {
    text id PK
    text module_id FK
    int starts_at
    int duration_minutes
  }
  enrollments {
    text id PK
    text student_id FK
    text module_id FK
  }
  attendances {
    text session_id PK,FK
    text student_id PK,FK
    bool present "anwesend / abwesend"
  }
```

- **Semester:** Ein Modul gehört zu dem Semester, in dem es beginnt. Eine Anmeldung gilt damit für ein Semester; im nächsten Semester wählen die Schüler neu. Lehrpersonen können ein Modul mit einem Klick fürs 2. Semester übernehmen.
- **Externe Angebote** (z. B. Rotes Kreuz) sind normale Module mit ausgefülltem Feld `partner`. Eine Lehrperson der Schule bleibt verantwortlich.
- Eine Anmeldung ist pro Schüler und Modul eindeutig (`UNIQUE(student_id, module_id)`).
- Eine Anwesenheit ist pro Termin und Schüler eindeutig (Primärschlüssel aus beiden).
- Löscht man ein Modul, verschwinden dessen Termine, Anmeldungen und Anwesenheiten mit (`ON DELETE CASCADE`).
- Zertifikate und Kurzbestätigungen werden nicht gespeichert, sondern bei jedem Abruf aus diesen Daten erzeugt (passen also immer zu den besuchten Modulen).

## 4. Ablauf der Anmeldung

```mermaid
flowchart TD
  R[Schüler registriert sich selbst<br/>mit Schul-E-Mail] --> B[Schüler öffnet „Module wählen“<br/>sortiert nach Semester, mit Suche und Filtern]
  B --> C{Anmeldung für dieses Modul offen?<br/>ohne Zeitraum: bis das Modul vorbei ist<br/>mit Zeitraum der Lehrperson: nur darin}
  C -- nein --> X[Hinweis: beginnt bald oder geschlossen]
  C -- ja --> K{Überschneiden sich kommende Termine<br/>mit einem gebuchten Modul?}
  K -- ja --> Z[Hinweis: Zeitüberschneidung mit …<br/>nur die Lehrperson kann eintragen]
  K -- nein --> D{Freier Platz?<br/>Angemeldet unter Höchstzahl}
  D -- nein --> Y[„Das Modul ist bereits voll.“]
  D -- ja --> E[Anmeldung gespeichert, gilt für dieses Semester]
  E --> F[Schüler erscheint in der Teilnehmerliste der Lehrperson]
  E --> G[Abmelden möglich, bis die erste Anwesenheit erfasst ist]
  H[Lehrperson oder Admin] --> I[trägt jederzeit ein oder aus<br/>auch über die Höchstzahl hinaus, mit Warnung]
```

Die Platzprüfung und das Speichern passieren in **einer** SQL-Anweisung (`INSERT … SELECT … WHERE count(*) < max`). So kann ein Modul auch bei gleichzeitigen Anmeldungen nicht überbucht werden.

Zeitüberschneidung: Zwei Termine überschneiden sich, wenn einer beginnt, bevor der andere endet (`sessionsOverlap` in `src/lib/rules.ts`, als SQL in `studentClashes` in `src/lib/data.ts`). Nur kommende Termine zählen; direkt aufeinanderfolgende Termine sind erlaubt.

## 5. Ablauf der Anwesenheit

```mermaid
flowchart TD
  A[Modul wird angelegt] --> B[Termine werden erzeugt<br/>einmalig · wöchentlich · individuelle Daten]
  B --> C[Termintag erreicht]
  C --> L[Ab 15 Minuten vor Beginn erscheint bei der Lehrperson<br/>automatisch die Live-Ansicht]
  L --> D[1. Anwesenheit kontrollieren<br/>2. Überblick: Angemeldete, heute anwesend, bisherige Quoten]
  D --> E[Pro Teilnehmer: Anwesend oder Abwesend<br/>„Alle anwesend“ als Abkürzung]
  E --> F[Gespeichert; nachträgliche Korrektur möglich]
  F --> G[Stunden, Quote und Ampel aktualisieren sich sofort]
  C -. später noch nicht erfasst .-> H[Übersicht der Lehrperson:<br/>„Anwesenheit eintragen“]
```

Die Übersicht der Lehrperson prüft jede Minute, ob ein Termin beginnt, und zeigt die Live-Ansicht dann von selbst. Auf allen anderen Seiten erinnert ein Hinweis oben an den laufenden Termin.

## 6. Stundenberechnung

Alle Regeln stehen in `src/lib/rules.ts` und sind mit Tests abgesichert (`tests/rules.test.ts`, `tests/data.test.ts`).

| Größe | Formel |
|---|---|
| **Absolvierte Stunden** | Summe der Termindauern, bei denen der Schüler **anwesend** war (Dauer = Uhrzeit „bis“ − „von“, z. B. 12:00–14:15 = 135 Minuten) |
| **Offene Stunden** | Stundenziel des Schuljahres − absolvierte Stunden (nie unter 0) |
| **Stattgefundene Stunden** | Summe der Termine, für die die Anwesenheit des Schülers erfasst ist |
| **Anwesenheitsquote** | besuchte Stunden ÷ stattgefundene Stunden × 100 |
| **Ampel** | 🟢 ab 80 % · 🟡 60 bis unter 80 % · 🔴 unter 60 % · ⚪ neutral, solange kein Termin stattgefunden hat |
| **Erfolgreich** | Modul abgeschlossen (letzter Termin hat begonnen) **und** Quote ≥ 80 % → PDF-Zertifikat |
| **Nicht ausreichend zugeteilt** | Summe aller gebuchten Modulstunden < Stundenziel |

**Beispiel:** Ein Modul hat 4 Termine à 90 Minuten. Drei haben stattgefunden, der Schüler war bei zwei davon.
Besucht 3 h, stattgefunden 4,5 h → Quote 67 % → 🟡 gelb. Bei Stundenziel 175 h sind noch 172 h offen.

Nur besuchte Stunden zählen. Ein nicht erfasster Termin senkt die Quote nicht, er taucht stattdessen als offene Kontrolle bei der Lehrperson auf.

## 7. Navigation, Übersicht und Exporte

Bewusst wenige Ansichten: oben eine Kopfzeile mit höchstens drei Reitern, rechts das Konto-Menü (Profil, Abmelden). Keine Seitenleiste.

| Rolle | Reiter |
|---|---|
| Administrator | Übersicht · Module · Personen |
| Lehrperson | nur die Übersicht „Meine Module“ |
| Schüler | Übersicht · Module wählen · Zertifikate & Kurzbestätigung |

Alles Weitere liegt auf der Übersicht: Der Administrator steuert dort die Anmeldung, sieht die Kennzahlen, die zu wenig zugeteilten Schüler, die Stunden aller Schüler mit Ampel und lädt die Exporte. Schuljahr-Einstellungen öffnet der Knopf „Schuljahr“.

| Rolle | Dashboard |
|---|---|
| Schüler | Fortschritt zum Jahresziel, absolvierte und offene Stunden, Quote mit Ampel, eigene Module, nächste Termine, Zertifikate |
| Lehrperson | Zuerst „Anwesenheit eintragen“ für vergangene Termine, dann eigene Module mit Teilnehmerzahl und nächste Termine |
| Administrator | Anzahl Schüler, Module, Anmeldungen, Stundenübersicht, nicht ausreichend zugeteilte Schüler, Anmeldestatus |

CSV-Exporte (auf der Übersicht des Administrators, für Excel mit Semikolon): Module · Teilnehmer je Modul · Stunden je Schüler · nicht zugeteilte Schüler · erfolgreiche Module je Schüler · Anwesenheitsübersicht. Jeder Export lässt sich auch für frühere Schuljahre abrufen.

## 8. Datenschutz und Sicherheit

- Daten liegen in Cloudflare D1 mit Standort EU (`jurisdiction: "eu"`).
- Passwörter nur als PBKDF2-Hash, Login-Cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- Rollenprüfung auf dem Server bei jeder Anfrage; Schüler sehen ausschließlich eigene Daten.
- Sicherheits-Header (CSP, HSTS, X-Frame-Options) in `next.config.ts`.
- Kein Tracking, keine Cookies außer dem Login. Einziger externer Dienst ist optional Resend für „Passwort vergessen“-Codes und Absagen per Mail.
- Selbstregistrierung ohne E-Mail-Bestätigung (nur Schuladresse erlaubt). „Passwort vergessen“ per Code an die Schul-E-Mail (wenn Mailversand eingerichtet); Codes nur als SHA-256-Hash, 15 Minuten gültig, höchstens 5 Versuche.
- Löschschutz: Module und Termine mit erfasster Anwesenheit lassen sich nicht löschen, damit Stunden und Zertifikate erhalten bleiben.
- „Auf allen Geräten abmelden“ im Profil erneuert den `login_key`.
- Datenschutzerklärung (`/datenschutz`) und Impressum (`/impressum`) sind ohne Anmeldung erreichbar.
- Deaktivierte Konten können sich nicht anmelden; ihre Daten bleiben für die Historie erhalten.

## 9. Kostenloser Cloudflare-Tarif

| Grenze | ChoiceFTM |
|---|---|
| Worker-Größe 3 MB (komprimiert) | ca. 1,5 MB |
| 100 000 Anfragen pro Tag | genügt für eine Schule |
| D1: 5 GB, 5 Mio. gelesene Zeilen pro Tag | Summen werden in wenigen Abfragen berechnet |
| CPU-Zeit 10 ms pro Anfrage | PBKDF2 und PDF-Erzeugung laufen in der nativen Web-Crypto bzw. schlank |
