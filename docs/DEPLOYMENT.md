# Deployment auf Cloudflare

ChoiceFTM läuft als Cloudflare Worker mit D1-Datenbank und R2-Bucket. Alles bleibt im kostenlosen Tarif, solange die Grenzen aus [ARCHITEKTUR.md](ARCHITEKTUR.md#kostenloser-cloudflare-tarif) eingehalten werden.

## Einmalige Einrichtung

```bash
# 1. Bei Cloudflare anmelden (öffnet den Browser) – oder CLOUDFLARE_API_TOKEN setzen
npx wrangler login

# 2. D1-Datenbank anlegen (Standort Westeuropa)
npx wrangler d1 create choiceftm --location=weur
#    → die ausgegebene database_id in wrangler.jsonc bei "d1_databases" eintragen

# 3. R2-Bucket anlegen (Daten bleiben in der EU)
#    R2 muss einmalig im Cloudflare-Dashboard aktiviert werden (kostenlos, ggf. Zahlungsmittel hinterlegen).
npx wrangler r2 bucket create choiceftm-files --jurisdiction=eu
#    → bei EU-Jurisdiktion in wrangler.jsonc beim Bucket "jurisdiction": "eu" ergänzen

# 4. Datenbankschema anlegen
npm run db:migrate:remote

# 5. Ersten Administrator anlegen (nur für eine Test-/Demo-Instanz: npm run db:seed:remote)
#    siehe Abschnitt "Ersten Administrator anlegen"

# 6. Bauen und veröffentlichen
npm run deploy
```

Nach dem ersten Deployment die tatsächliche Adresse (z. B. `https://choiceftm.<konto>.workers.dev` oder eine eigene Domain) in `wrangler.jsonc` unter `vars.APP_URL` eintragen und erneut `npm run deploy` ausführen.

### E-Mail-Versand (optional)

Für Einladungen und Passwort-Links per E-Mail ein kostenloses Konto bei [Resend](https://resend.com) anlegen, die Absender-Domain verifizieren und den Schlüssel als Secret hinterlegen:

```bash
npx wrangler secret put RESEND_API_KEY
```

`MAIL_FROM` in `wrangler.jsonc` auf eine Adresse der verifizierten Domain setzen. Ohne E-Mail-Versand können Administratoren Einladungs- und Passwort-Links in der Benutzerverwaltung kopieren und selbst weitergeben.

### Ersten Administrator anlegen

```bash
# Passwort-Hash erzeugen
npx tsx -e 'import("./src/lib/auth/password.ts").then(async m => console.log(await m.hashPassword(process.argv[1])))' 'Ein-sicheres-Passwort1'

# Konto in D1 anlegen (Hash einsetzen)
npx wrangler d1 execute choiceftm --remote --command \
  "INSERT INTO users (id, email, first_name, last_name, role, status, password_hash) VALUES (lower(hex(randomblob(16))), 'admin@schule.example', 'Vorname', 'Nachname', 'ADMIN', 'ACTIVE', '<HASH>');"
```

Alle weiteren Konten legt der Administrator in der Oberfläche an.

## Laufender Betrieb

| Aufgabe | Befehl |
|---|---|
| Neue Version veröffentlichen | `npm run db:migrate:remote && npm run deploy` |
| Logs live ansehen | `npx wrangler tail` |
| Datenbank sichern | `npx wrangler d1 export choiceftm --remote --output=backup.sql` |
| Auf früheren Zeitpunkt zurücksetzen | `npx wrangler d1 time-travel restore choiceftm --timestamp=<ISO-Zeit>` |

### Empfohlene Einstellungen im Cloudflare-Dashboard

- **Rate Limiting:** unter *Security → WAF → Rate limiting rules* eine kostenlose Regel für Pfad `/login` (z. B. 20 Anfragen pro Minute und IP).
- **Eigene Domain:** unter *Workers → choiceftm → Settings → Domains & Routes*.

## Automatisches Deployment (optional)

Die GitHub-Action in `.github/workflows/ci.yml` prüft jeden Pull Request. Für automatische Deployments bei Merge nach `main` kann ein Job mit `cloudflare/wrangler-action` ergänzt werden; dafür werden die Repository-Secrets `CLOUDFLARE_API_TOKEN` (Rechte: *Workers Scripts: Edit*, *D1: Edit*) und `CLOUDFLARE_ACCOUNT_ID` benötigt.
