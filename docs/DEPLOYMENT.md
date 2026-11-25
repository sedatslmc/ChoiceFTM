# Deployment auf Cloudflare

ChoiceFTM läuft als Cloudflare Worker mit D1-Datenbank. Einen R2-Bucket braucht es nicht, Zertifikate werden beim Abruf als PDF erzeugt. Alles bleibt im kostenlosen Tarif, solange die Grenzen aus [ARCHITEKTUR.md](ARCHITEKTUR.md#kostenloser-cloudflare-tarif) eingehalten werden.

## Empfohlen: Cloudflare Workers Builds (Git-Anbindung)

Cloudflare baut und veröffentlicht die App bei jedem Push auf `main` selbst. Es wird **kein API-Token** benötigt.

1. Im Cloudflare-Dashboard **Workers & Pages → Create → Import a repository** wählen und das GitHub-Repository `ChoiceFTM` verbinden.
2. Einstellungen:

   | Feld | Wert |
   |---|---|
   | Project name | `choiceftm` (muss mit `name` in `wrangler.jsonc` übereinstimmen) |
   | Production branch | `main` |
   | Build command | `npm run build` (Standard) |
   | Deploy command | `npx wrangler deploy` (Standard) |
   | Non-production branch deploy command | `npx wrangler versions upload` (Standard) |

3. **Save and Deploy.** Beim ersten Deployment legt Wrangler die D1-Datenbank `choiceftm` automatisch an, mit Datenhaltung in der EU (`jurisdiction: "eu"`). Das Datenbankschema richtet die App beim ersten Aufruf selbst ein (`src/db/migrate.ts`); neue Migrationen werden nach jedem Deployment ebenso automatisch angewendet.
4. Die angezeigte Adresse (`https://choiceftm.<konto>.workers.dev`) öffnen. Solange es noch kein Konto gibt, erscheint die **Ersteinrichtung**: dort den ersten Administrator anlegen. Danach ist die Seite gesperrt. Optional kann vorher unter *Settings → Variables and Secrets* eine Variable `SETUP_CODE` gesetzt werden, die bei der Einrichtung abgefragt wird.
5. Optional unter *Settings → Variables and Secrets*:
   - `APP_URL`: feste Adresse für Links in E-Mails (ohne Angabe wird die aufgerufene Adresse verwendet)
   - `MAIL_FROM` und Secret `RESEND_API_KEY`: E-Mail-Versand (siehe unten)

   Diese Werte bleiben bei jedem Deployment erhalten (`keep_vars` in `wrangler.jsonc`).

Falls die Datenbank nicht automatisch angelegt werden kann (fehlende Rechte des Build-Tokens), im Dashboard unter **Storage & Databases → D1 → Create** eine Datenbank mit dem Namen `choiceftm` und dem Standort *EU (Jurisdiction)* anlegen und den Build erneut starten. Sie wird über den Namen verbunden.

## Alternative: Deployment über die Kommandozeile

```bash
# 1. Bei Cloudflare anmelden (öffnet den Browser) – oder CLOUDFLARE_API_TOKEN setzen
npx wrangler login

# 2. Bauen und veröffentlichen (legt die D1-Datenbank beim ersten Mal an)
npm run deploy

# 3. Optional: Migrationen direkt anwenden statt beim ersten Aufruf
npm run db:migrate:remote
```

Danach die Adresse öffnen und die Ersteinrichtung durchführen (siehe oben). Für eine reine Test- oder Demo-Instanz können stattdessen Demodaten eingespielt werden: `npm run db:seed:remote`.

### E-Mail-Versand (optional)

Für Einladungen und Passwort-Links per E-Mail ein kostenloses Konto bei [Resend](https://resend.com) anlegen, die Absender-Domain verifizieren und den Schlüssel als Secret hinterlegen:

```bash
npx wrangler secret put RESEND_API_KEY
```

`MAIL_FROM` in `wrangler.jsonc` auf eine Adresse der verifizierten Domain setzen. Ohne E-Mail-Versand können Administratoren Einladungs- und Passwort-Links in der Benutzerverwaltung kopieren und selbst weitergeben.

## Laufender Betrieb

| Aufgabe | Befehl |
|---|---|
| Neue Version veröffentlichen | Push bzw. Merge nach `main` (Workers Builds) oder `npm run deploy` |
| Logs live ansehen | `npx wrangler tail` |
| Datenbank sichern | `npx wrangler d1 export choiceftm --remote --output=backup.sql` |
| Auf früheren Zeitpunkt zurücksetzen | `npx wrangler d1 time-travel restore choiceftm --timestamp=<ISO-Zeit>` |

### Empfohlene Einstellungen im Cloudflare-Dashboard

- **Rate Limiting:** unter *Security → WAF → Rate limiting rules* eine kostenlose Regel für Pfad `/login` (z. B. 20 Anfragen pro Minute und IP).
- **Eigene Domain:** unter *Workers → choiceftm → Settings → Domains & Routes*.
