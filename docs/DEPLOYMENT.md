# Deployment auf Cloudflare

ChoiceFTM läuft als Cloudflare Worker mit einer D1-Datenbank, komplett im kostenlosen Tarif. Weitere Dienste (R2, E-Mail) braucht es nicht.

## Cloudflare Workers Builds (Git-Anbindung)

Cloudflare baut und veröffentlicht die App bei jedem Merge auf `main` selbst.

| Feld | Wert |
|---|---|
| Project name | `choiceftm` (wie `name` in `wrangler.jsonc`) |
| Production branch | `main` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |

Datenbankänderungen kommen als Migrationen (`drizzle/`), die die App beim ersten Aufruf nach dem Deployment selbst anwendet; vorhandene Daten bleiben dabei erhalten. Beim ersten Deployment legt Wrangler die D1-Datenbank **`choiceftm-v2`** automatisch an (Standort EU). Das Schema richtet die App beim ersten Aufruf selbst ein (`src/db/migrate.ts`), spätere Migrationen ebenso.

> Die frühere Datenbank `choiceftm` (vor dem schlanken Neuaufbau) wird nicht mehr verwendet und bleibt unverändert erhalten. Sie kann im Dashboard unter *Storage & Databases → D1* gelöscht werden, sobald sie nicht mehr gebraucht wird.

Danach die Adresse öffnen. Solange es noch kein Konto gibt, erscheint die **Ersteinrichtung** (`/einrichtung`): dort den ersten Administrator anlegen. Optional kann vorher unter *Settings → Variables and Secrets* die Variable `SETUP_CODE` gesetzt werden, die bei der Einrichtung abgefragt wird.

Falls die Datenbank nicht automatisch angelegt werden kann, im Dashboard unter *Storage & Databases → D1 → Create* eine Datenbank `choiceftm-v2` mit Standort *EU (Jurisdiction)* anlegen und den Build erneut starten.

## Erste Schritte nach der Einrichtung

1. **Schuljahr** anlegen (Stundenziel, optional Beginn des 2. Semesters, „aktiv“).
2. Beim Schuljahr die **Klassen** eintragen und **Lehrpersonen** anlegen. **Schüler** registrieren sich selbst unter `/registrieren` mit ihrer Schul-E-Mail.
3. **Module** anlegen (Admin oder Lehrperson); die Termine werden dabei erzeugt.
4. Schüler melden sich an (grundsätzlich jederzeit), Lehrpersonen erfassen die Anwesenheit in der Live-Ansicht.

## Laufender Betrieb

| Aufgabe | Befehl |
|---|---|
| Neue Version veröffentlichen | Merge nach `main` |
| Logs live ansehen | `npx wrangler tail` |
| Datenbank sichern | `npx wrangler d1 export choiceftm-v2 --remote --output=backup.sql` |
| Auf früheren Zeitpunkt zurücksetzen | `npx wrangler d1 time-travel restore choiceftm-v2 --timestamp=<ISO-Zeit>` |

Passwort vergessen: Mit eingerichtetem Mailversand (siehe unten) setzen Schüler und Lehrpersonen es unter `/passwort-vergessen` selbst per Code zurück. Sonst setzt ein Administrator unter *Benutzer → Person → Neues Passwort* ein neues Passwort.

## Gastzugang für Präsentationen (QR-Code)

Für Zuschauer gibt es eine eigene, zweite D1-Datenbank `choiceftm-demo` (Binding `DEMO_DB`). Sie wird beim nächsten
Deployment automatisch angelegt, genau wie `choiceftm-v2`; im Dashboard ist nichts zu tun. Die echte Datenbank bleibt
unverändert.

- Tools rechts → **QR-Code zum Ausprobieren** zeigt den QR-Code im Vollbild und öffnet den Gastzugang für 4 Stunden.
  Wer scannt, landet auf `/gast` und wählt „Als Schüler/in“ oder „Als Lehrperson“, ganz ohne Anmeldung.
- Gäste lesen und schreiben nur in der Testdatenbank (Gast-Cookie `cftm_gast`, siehe `src/db/index.ts`). Mails werden
  dort nie verschickt, Löschen und Passwortänderung sind gesperrt.
- Die Testschule (Schuljahr, 5 Lehrpersonen, 30 Schüler, 10 Module) wird bei der ersten Präsentation eines Tages frisch
  aufgesetzt; im Modul „Robotik & Programmieren“ läuft immer gerade ein Termin. „Testschule zurücksetzen“ setzt sie
  jederzeit neu auf. Jeder Schüler-Gast bekommt ein eigenes Testkonto („Test Schüler 1“, „Test Schüler 2“ …), alle Lehrer-Gäste teilen sich das Testkonto „Test Lehrer“.

## E-Mail-Versand (optional, kostenlos)

Mit Mailversand funktioniert „Passwort vergessen“ und angemeldete Schüler bekommen eine Mail, wenn ein kommender Termin oder ein Modul abgesagt wird. Ohne Mailversand läuft alles wie bisher. Eine E-Mail-Bestätigung bei der Registrierung gibt es bewusst nicht.

1. Konto bei [Resend](https://resend.com) anlegen (kostenlos bis 3 000 Mails im Monat, 100 pro Tag).
2. Unter *Domains* eine eigene Domain hinzufügen und die angezeigten DNS-Einträge setzen. Ohne eigene Domain verschickt Resend nur an die eigene Adresse.
3. Unter *API Keys* einen Schlüssel mit „Sending access“ erzeugen.
4. Im Cloudflare-Dashboard: *Workers & Pages → choiceftm → Settings → Variables and Secrets*:
   - `RESEND_API_KEY` = der Schlüssel (Typ **Secret**)
   - `MAIL_FROM` = Absender, z. B. `ChoiceFTM <noreply@deine-domain.at>`
5. Speichern; die Variablen gelten sofort und bleiben bei jedem Deployment erhalten (`keep_vars`).
