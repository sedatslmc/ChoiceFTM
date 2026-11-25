# Architektur

## Überblick

ChoiceFTM ist eine einzelne Next.js-Anwendung (App Router), die Oberfläche und Backend vereint. Sie läuft als **Cloudflare Worker** (gebaut mit OpenNext). Alle Daten liegen in **Cloudflare D1** (SQLite). Zertifikate werden als PDF beim Abruf erzeugt, ein Dateispeicher (R2) ist daher nicht nötig. Auf die Datenbank wird ausschließlich serverseitig über Drizzle ORM zugegriffen.

```
Browser ──► Cloudflare Worker (Next.js über OpenNext)
             ├─ middleware.ts               Umleitung ohne Sitzungs-Cookie
             ├─ Server Components           Lesen (Seiten, Dashboards)
             ├─ Server Actions (src/server) Schreiben, mit Berechtigungsprüfung
             ├─ Route Handler (app/api)     Health-Check, später CSV/PDF
             └─ src/lib                     Auth, Rechte, Services, Validierung
                    │                 │
                    ▼                 ▼
          D1-Datenbank (Binding DB)
```

- **Lesen** geschieht in Server Components direkt über Drizzle. Dadurch gelangen keine unnötigen Daten in den Browser und es gibt keine zusätzliche API-Schicht.
- **Schreiben** geschieht über Server Actions in `src/server/`. Jede Action prüft zuerst die Berechtigung, validiert die Eingaben mit Zod und schreibt zusammengehörige Änderungen atomar mit `db.batch([...])` (D1 kennt keine interaktiven Transaktionen).
- **Geschäftslogik**, die mehrere Bereiche betrifft (z. B. Stundenberechnung), liegt in `src/lib/services/`. Reine Berechnungen sind von der Datenbank getrennt (z. B. `hour-summary.ts`) und dadurch einfach testbar.
- **Zugriff auf Cloudflare-Bindings** über `getCloudflareContext()` (`src/db/index.ts`, `src/lib/env.ts`). Im Entwicklungsmodus stellt `initOpenNextCloudflareForDev()` (in `next.config.ts`) lokale Simulationen bereit.

## Kostenloser Cloudflare-Tarif

Die Anwendung ist auf die Grenzen des kostenlosen Tarifs ausgelegt:

| Grenze (Free) | ChoiceFTM |
|---|---|
| Worker-Größe 3 MB (komprimiert) | ca. 1,2 MB |
| 100 000 Anfragen pro Tag | reicht für mehrere tausend aktive Nutzer täglich |
| D1: 5 GB Speicher, 5 Mio. gelesene / 100 000 geschriebene Zeilen pro Tag | Indizes auf allen Filter- und Fremdschlüsselspalten halten gelesene Zeilen gering |
| **10 ms CPU-Zeit pro Anfrage** | normale Seitenaufrufe liegen darunter; siehe Hinweis |

**Hinweis zur CPU-Zeit:** Das sichere Hashen von Passwörtern ist absichtlich rechenintensiv. Anmeldung und Passwortänderung benötigen daher mehr CPU-Zeit als normale Seitenaufrufe. Cloudflare toleriert gelegentliche Überschreitungen, garantiert sie im kostenlosen Tarif aber nicht. Falls Anmeldungen mit „Exceeded CPU limit“ abbrechen, gibt es zwei Wege: den Workers-Paid-Tarif (5 USD/Monat, 30 s CPU-Zeit) oder eine geringere Iterationszahl in `src/lib/auth/password.ts` (zulasten der Sicherheit). Bestehende Passwörter bleiben in beiden Fällen gültig, weil die Iterationszahl im Hash gespeichert ist.

## Datenmodell

Das vollständige Modell steht kommentiert in `src/db/schema.ts`. Es deckt bereits alle Bereiche der Spezifikation (Kapitel 11) ab, damit spätere Phasen ohne Umbau darauf aufsetzen können. Migrationen liegen als SQL in `drizzle/`. `npm run db:generate` bündelt sie zusätzlich nach `src/db/migrations.generated.ts`; der Worker wendet ausstehende Migrationen beim ersten Aufruf selbst an (`src/db/migrate.ts`, gleiche Tabelle `d1_migrations` wie `wrangler d1 migrations apply`). So braucht das Deployment über Workers Builds keinen eigenen Datenbank-Zugang.

| Bereich | Tabellen |
|---|---|
| Benutzer & Auth | `users`, `student_profiles`, `staff_profiles`, `sessions`, `verification_tokens`, `auth_accounts` |
| Schuljahre & Einstellungen | `school_years` (Stundenziel, Stundenmodell, Ampel-Grenzwerte, Zuteilungsmodus), `registration_phases`, `student_hour_targets`, `app_settings` |
| Module | `modules`, `module_categories`, `providers`, `module_supervisors`, `module_sessions` (Termine) |
| Anmeldung | `enrollments` (Status: angemeldet, zugeordnet, Warteliste, nicht zugeteilt, abgemeldet) |
| Anwesenheit & Stunden | `attendances` (pro Termin und Schüler), `hour_adjustments` (manuelle Korrekturen mit Benutzer und Zeitstempel) |
| Abschluss | `module_completions`, `certificates` (Nummer; das PDF wird beim Abruf erzeugt) |
| Protokoll | `audit_logs` |

Wichtige Entscheidungen:

- **Minuten statt Dezimalstunden.** Alle Dauern (`total_minutes`, `duration_minutes`, `credited_minutes`) sind ganze Minuten. Das vermeidet Rundungsfehler bei Summen über viele Termine.
- **Zeitpunkte** als Millisekunden-Zeitstempel, **Kalendertage** (Schuljahresbeginn, Modulstart) als Text `YYYY-MM-DD`.
- **Aufzählungen** (Rollen, Status) als Text mit festen Werten, in TypeScript typisiert.
- **Schuljahr als Klammer.** Module, individuelle Stundenziele und Korrekturen gehören zu einem Schuljahr. Mehrere Schuljahre können parallel existieren, historische Daten bleiben erhalten (Module verhindern das Löschen ihres Schuljahres).
- **„Noch nicht angemeldet“** ist kein gespeicherter Status, sondern ergibt sich aus dem Fehlen einer Anmeldung.
- **Förderstunde** ist ein Modul mit `kind = SUPPORT`. Ob sie zum Jahresziel zählt, steuert `school_years.support_counts_to_target`.
- **Anwesenheit und Stunden.** Pro Termin und Schüler genau ein Eintrag in `attendances` (eindeutig über `session_id` + `student_id`, Speichern ist ein Upsert). `credited_minutes` wird beim Speichern festgehalten: volle Termindauer bei *Anwesend*, sonst 0. Absolvierte Stunden = Summe `credited_minutes` + Summe `hour_adjustments`. Teilnahmequote = anwesend ÷ (anwesend + abwesend), *Entschuldigt* zählt weder für noch gegen die Quote. Die Ampel nutzt die Grenzwerte des Schuljahres und bleibt grau, solange weniger als die Mindestzahl an Terminen erfasst ist (Regeln in `src/lib/attendance-rules.ts`).
- **Abschlüsse und Zertifikate.** `module_completions` hält den bestätigten Abschluss je Schüler und Modul. Ein Abschluss „Erfolgreich“ legt in derselben Transaktion einen Eintrag in `certificates` (eindeutige Nummer) an, eine Rücknahme entfernt ihn. Das PDF entsteht bei jedem Abruf unter `/api/zertifikate/<id>` neu (`src/lib/certificate-pdf.ts`), `document_key` bleibt leer. So braucht ChoiceFTM keinen R2-Speicher, und geänderte Einstellungen gelten sofort.
- **CSV-Exporte** laufen über `/api/export/<art>` mit denselben Filterparametern wie die Seiten. Jede Art ist an eine Berechtigung gebunden, Lehrpersonen erhalten nur Daten ihrer Module.
- **Korrelierte Unterabfragen** in Select-Feldern nutzen `col()` aus `src/db/sql.ts`, weil Drizzle ohne Join den Tabellennamen weglässt und `"id"` sonst auf die innere Tabelle zeigen würde.
- **Modul-ID** ist eine fortlaufende Nummer (`modules.number`) für die Anzeige; intern wird eine UUID verwendet.
- **Termine** (`module_sessions`) werden aus Terminmodell, Zeitraum, Startzeit (`modules.default_start_time`) und Dauer erzeugt (`src/lib/services/schedule.ts`, höchstens 60). `modules.total_minutes` wird nach jeder Terminänderung aus den nicht abgesagten Terminen neu berechnet. Eingaben erfolgen in Ortszeit (`Europe/Berlin`, `src/lib/time.ts`), gespeichert wird UTC.
- **Schreibvorgänge mit mehreren Tabellen** laufen über `db.batch([...])`, weil D1 keine interaktiven Transaktionen kennt. Ein Batch wird atomar ausgeführt.
- **Anmeldung:** Eine Zeile pro Schüler und Modul (`enrollments`). Belegt ist ein Platz nur durch `ASSIGNED`. Die Platzvergabe bei „First come, first served“ ist ein einzelnes `INSERT … SELECT … WHERE (Belegung) < max_participants`, damit gleichzeitige Anmeldungen nicht überbuchen. Regeln ohne Datenbankzugriff liegen in `src/lib/registration-rules.ts` (getestet).
- **Betreuer** sind Benutzer mit Rolle `TEACHER`. Externe Betreuer haben `staff_profiles.is_external` und optional einen Anbieter (z. B. Rotes Kreuz).

## Authentifizierung

- **Passwörter** werden mit PBKDF2-HMAC-SHA256 (100 000 Iterationen, 16 Byte Salt) über die Web Crypto API gehasht. Argon2 oder bcrypt sind in Cloudflare Workers nicht als native Module verfügbar und als WebAssembly für den kostenlosen Tarif zu langsam.
- **Sitzungen** sind serverseitig: Im HttpOnly-Cookie `cftm_session` liegt ein zufälliges 256-Bit-Token, in der Datenbank nur dessen SHA-256-Hash. Sitzungen laufen nach 14 Tagen ab und verlängern sich bei Nutzung. Bei Deaktivierung, Rollen- oder Passwortänderung werden alle Sitzungen des Kontos beendet.
- **Passwort vergessen / Einladung:** Einmal-Tokens (`verification_tokens`, nur Hash gespeichert), 1 Stunde bzw. 7 Tage gültig. Die Antwort verrät nicht, ob ein Konto existiert.
- **Brute-Force-Schutz:** höchstens 5 Fehlversuche pro E-Mail und IP in 15 Minuten (`src/lib/rate-limit.ts`). Der Zähler liegt in D1 (Tabelle `rate_limits`, Schlüssel als SHA-256-Hash), damit er für alle Worker-Instanzen gilt; zusätzlich kann in Cloudflare kostenlos eine Rate-Limiting-Regel für `/login` angelegt werden (siehe DEPLOYMENT.md).
- **Single Sign-on (vorbereitet):** `auth_accounts` verknüpft ein Konto mit einem externen Identitätsanbieter (`provider` + `provider_account_id`). `password_hash` ist optional, sodass reine SSO-Konten möglich sind. Für die Anbindung genügt ein Route Handler für den OIDC-Callback, der nach erfolgreicher Prüfung `createSession(userId)` aufruft.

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
- Protokollierung wichtiger Änderungen in `audit_logs` (wer, was, wann, IP).
- **DSGVO:** Gespeichert werden nur betriebsnotwendige Daten. Für den Betrieb festzulegen: D1-Datenbank in der EU-Jurisdiktion (in `wrangler.jsonc` gesetzt), Löschfristen für archivierte Schuljahre und ein Auftragsverarbeitungsvertrag mit Cloudflare (im Dashboard verfügbar).
- **Sicherungen:** D1 bietet „Time Travel“ (Wiederherstellung auf jeden Zeitpunkt der letzten 7 Tage im kostenlosen Tarif). Zusätzlich empfiehlt sich ein regelmäßiger Export mit `wrangler d1 export`.
