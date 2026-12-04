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

Passwort vergessen: Ein Administrator setzt unter *Benutzer → Person → Neues Passwort* ein neues Passwort.
