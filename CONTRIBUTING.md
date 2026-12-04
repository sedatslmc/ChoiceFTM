# Mitarbeiten an ChoiceFTM

## Ablauf

1. Aktuellen Stand holen: `git checkout main && git pull`
2. Branch anlegen: `feature/…`, `fix/…` oder `docs/…`
3. Änderungen umsetzen, dabei:
   - `npm run lint`, `npm run typecheck` und `npm test` müssen grün sein; bei Änderungen an Seiten oder Abläufen zusätzlich `npm run test:e2e` (läuft auch in der CI)
   - neue Geschäftslogik bekommt Tests in `tests/`
4. Pull Request gegen `main` öffnen und die Vorlage ausfüllen. Die CI prüft Lint, Typen, Tests, Migrationen und Build.

## Konventionen

- **Sprache:** Oberfläche, Dokumentation und Commit-Beschreibungen auf Deutsch; Code-Bezeichner (Variablen, Funktionen, Datenbankfelder) auf Englisch.
- **URLs** sind deutsch (`/benutzer`, `/meine-module`).
- **Datenbankzugriff** über `getDb()` aus `@/db` (Drizzle).
- **Zeitdauern** werden in Minuten gespeichert (`…Minutes`), Stundenziele in ganzen Stunden (`…Hours`). Umrechnung nur in der Anzeige (`src/lib/utils.ts`).
- **Berechtigungen** werden ausschließlich serverseitig geprüft:
  - Seiten: `requireUser("ADMIN", …)` (leitet um)
  - Server Actions und API-Routen: `assertUser("ADMIN", …)` (wirft) und bei Modulen zusätzlich `canManageModule`
- **Rechenregeln** (Stunden, Quote, Ampel, Anmeldezeitraum, Termine) stehen ausschließlich in `src/lib/rules.ts`.
- **Server Actions** liegen in `src/server/`. Hilfsfunktionen, die nicht vom Browser aufrufbar sein dürfen, gehören **nicht** in eine `"use server"`-Datei, sondern nach `src/lib/` (mit `import "server-only"`).
- **UI:** vorhandene Komponenten aus `src/components/ui` verwenden; Farben nur über die Design-Tokens (`bg-surface`, `text-muted-foreground`, `bg-success-soft` …), damit der Dunkelmodus funktioniert.

## Datenbankänderungen

1. `src/db/schema.ts` anpassen
2. `npm run db:generate -- --name kurze_beschreibung` erzeugt eine SQL-Migration in `drizzle/` (danach bündelt `postdb:generate` die Migrationen automatisch für den Worker)
3. `npm run db:migrate:local` wendet sie lokal an
4. Migration mit committen. Bestehende Migrationen nie nachträglich ändern.
5. Ggf. `scripts/seed.ts` erweitern.

Hinweise zu D1 (SQLite):

- Keine interaktiven Transaktionen: zusammengehörige Schreibvorgänge mit `db.batch([...])` ausführen.
- `LIKE` ist nur für ASCII-Zeichen unabhängig von Groß-/Kleinschreibung.
- Code muss im Cloudflare-Laufzeitsystem laufen: keine nativen Node-Module, vor einem PR einmal `npm run preview` ausführen.
