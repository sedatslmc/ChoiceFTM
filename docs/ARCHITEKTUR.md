# Architektur

## Überblick

ChoiceFTM ist eine einzelne Next.js-Anwendung (App Router), die Oberfläche und Backend vereint. Alle Daten liegen in einer PostgreSQL-Datenbank, auf die ausschließlich serverseitig über Prisma zugegriffen wird.

```
Browser ──► Next.js (Node.js)
             ├─ middleware.ts              Umleitung ohne Sitzungs-Cookie
             ├─ Server Components          Lesen (Seiten, Dashboards)
             ├─ Server Actions (src/server) Schreiben, mit Berechtigungsprüfung
             ├─ Route Handler (app/api)    Exporte, Health-Check, später PDF/CSV
             └─ src/lib                    Auth, Rechte, Services, Validierung
                    │
                    ▼
               PostgreSQL (Prisma)
```

- **Lesen** geschieht in Server Components direkt über Prisma. Dadurch gelangen keine unnötigen Daten in den Browser und es gibt keine zusätzliche API-Schicht.
- **Schreiben** geschieht über Server Actions in `src/server/`. Jede Action prüft zuerst die Berechtigung, validiert die Eingaben mit Zod, schreibt in einer Transaktion und protokolliert wichtige Änderungen.
- **Geschäftslogik**, die mehrere Bereiche betrifft (z. B. Stundenberechnung), liegt in `src/lib/services/`, damit Dashboards, Auswertungen und Exporte dieselbe Berechnung nutzen.

## Datenmodell

Das vollständige Modell steht kommentiert in `prisma/schema.prisma`. Es deckt bereits alle Bereiche der Spezifikation (Kapitel 11) ab, damit spätere Phasen ohne Umbau darauf aufsetzen können.

| Bereich | Modelle |
|---|---|
| Benutzer & Auth | `User`, `StudentProfile`, `StaffProfile`, `Session`, `VerificationToken`, `AuthAccount` |
| Schuljahre & Einstellungen | `SchoolYear` (Stundenziel, Stundenmodell, Ampel-Grenzwerte, Zuteilungsmodus), `RegistrationPhase`, `StudentHourTarget`, `AppSetting` |
| Module | `Module`, `ModuleCategory`, `Provider`, `ModuleSupervisor`, `ModuleSession` (Termine) |
| Anmeldung | `Enrollment` (Status: angemeldet, zugeordnet, Warteliste, nicht zugeteilt, abgemeldet) |
| Anwesenheit & Stunden | `Attendance` (pro Termin und Schüler), `HourAdjustment` (manuelle Korrekturen mit Benutzer und Zeitstempel) |
| Abschluss | `ModuleCompletion`, `Certificate` |
| Protokoll | `AuditLog` |

Wichtige Entscheidungen:

- **Minuten statt Dezimalstunden.** Alle Dauern (`totalMinutes`, `durationMinutes`, `creditedMinutes`) sind ganze Minuten. Das vermeidet Rundungsfehler bei Summen über viele Termine.
- **Schuljahr als Klammer.** Module, individuelle Stundenziele und Korrekturen gehören zu einem Schuljahr. Mehrere Schuljahre können parallel existieren, historische Daten bleiben erhalten (Module sind per `onDelete: Restrict` vor dem Löschen eines Schuljahres geschützt).
- **„Noch nicht angemeldet“** ist kein gespeicherter Status, sondern ergibt sich aus dem Fehlen einer Anmeldung.
- **Förderstunde** ist ein Modul mit `kind = SUPPORT`. Ob sie zum Jahresziel zählt, steuert `SchoolYear.supportCountsToTarget`.
- **Modul-ID** ist ein fortlaufender Zähler (`Module.number`) für die Anzeige; intern wird eine CUID verwendet.
- **Betreuer** sind Benutzer mit Rolle `TEACHER`. Externe Betreuer haben `StaffProfile.isExternal` und optional einen `Provider` (z. B. Rotes Kreuz).

## Authentifizierung

- **Passwörter** werden mit Argon2id gehasht (OWASP-Parameter: 19 MiB, 2 Iterationen).
- **Sitzungen** sind serverseitig: Im HttpOnly-Cookie `cftm_session` liegt ein zufälliges 256-Bit-Token, in der Datenbank nur dessen SHA-256-Hash. Sitzungen laufen nach 14 Tagen ab und verlängern sich bei Nutzung. Bei Deaktivierung, Rollen- oder Passwortänderung werden alle Sitzungen des Kontos beendet.
- **Passwort vergessen / Einladung:** Einmal-Tokens (`VerificationToken`, nur Hash gespeichert), 1 Stunde bzw. 7 Tage gültig. Die Antwort verrät nicht, ob ein Konto existiert.
- **Brute-Force-Schutz:** höchstens 5 Fehlversuche pro E-Mail und IP in 15 Minuten (`src/lib/rate-limit.ts`, im Arbeitsspeicher; bei mehreren Instanzen durch Redis ersetzen).
- **Single Sign-on (vorbereitet):** `AuthAccount` verknüpft ein Konto mit einem externen Identitätsanbieter (`provider` + `providerAccountId`). `passwordHash` ist optional, sodass reine SSO-Konten möglich sind. Für die Anbindung genügt ein Route Handler für den OIDC-Callback, der nach erfolgreicher Prüfung `createSession(userId)` aufruft.

## Rollen und Berechtigungen

Drei Rollen: `ADMIN`, `TEACHER` (Lehrperson/Betreuer), `STUDENT`.

- Die Rechtetabelle in `src/lib/auth/permissions.ts` ordnet jeder Berechtigung die erlaubten Rollen zu.
- Seiten prüfen mit `requirePermission()`, Server Actions mit `assertPermission()`.
- Objektbezogene Regeln: `canManageModule()` (Lehrpersonen nur eigene Module), `canViewStudentData()` (Schüler nur eigene Daten).
- Die Navigation (`src/lib/navigation.ts`) ist pro Rolle definiert; nicht benötigte Bereiche erscheinen gar nicht.
- Die Middleware leitet nur Besucher ohne Cookie um. Sie ist **keine** Sicherheitsgrenze; jede Seite und Action prüft selbst.

## Designsystem

- Farben als CSS-Variablen in `src/app/globals.css` (Hell- und Dunkelmodus), in `tailwind.config.ts` als Tokens verfügbar: `primary`, `surface`, `muted`, `accent` sowie Statusfarben `success`, `warning`, `danger`, `neutral` (je mit `-soft`-Variante) für das Ampelsystem.
- Komponenten in `src/components/ui`: `Button`, `Input`, `Select`, `Textarea`, `Field`, `Card`, `Badge`, `Table`, `Avatar`, `Progress`, `Alert`, `StatCard`, `EmptyState`, `PageHeader`, `SubmitButton`.
- Mobile first: Tabellen werden auf dem Smartphone zu Listen, die Seitenleiste zu einem Menü.

## Sicherheit und Datenschutz

- Serverseitige Prüfung aller Berechtigungen; Schreibzugriffe nur über Server Actions (Next.js prüft dabei den `Origin`-Header als CSRF-Schutz).
- Sicherheits-Header (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, HSTS) in `next.config.ts`.
- Kein Open Redirect beim Login (`next` nur als relativer Pfad).
- Protokollierung wichtiger Änderungen in `AuditLog` (wer, was, wann, IP).
- **DSGVO:** Gespeichert werden nur betriebsnotwendige Daten. Für den Betrieb sind zusätzlich festzulegen: Löschfristen für archivierte Schuljahre, Auftragsverarbeitung mit dem Hoster, regelmäßige verschlüsselte Datenbanksicherungen (z. B. tägliches `pg_dump` mit 30 Tagen Aufbewahrung).

## Betrieb

- Build: `npm run build`, Start: `npm start` (Node.js ≥ 20.11)
- Vor jedem Deployment: `npm run db:deploy` (wendet Migrationen an)
- Health-Check: `GET /api/health` prüft die Datenbankverbindung
- Pflicht-Variablen: `DATABASE_URL`, `APP_URL`; für E-Mail `SMTP_*` und `MAIL_FROM`
