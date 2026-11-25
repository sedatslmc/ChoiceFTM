# Mitarbeiten an ChoiceFTM

## Ablauf

1. Aktuellen Stand holen: `git checkout main && git pull`
2. Branch anlegen: `phase-N-kurzbeschreibung` für Roadmap-Phasen, sonst `feature/…`, `fix/…` oder `docs/…`
3. Änderungen umsetzen, dabei:
   - `npm run lint`, `npm run typecheck` und `npm test` müssen grün sein
   - neue Geschäftslogik bekommt Tests in `tests/`
4. Pull Request gegen `main` öffnen und die Vorlage ausfüllen. Die CI prüft Lint, Typen, Tests, Migrationen und Build.

## Konventionen

- **Sprache:** Oberfläche, Dokumentation und Commit-Beschreibungen auf Deutsch; Code-Bezeichner (Variablen, Funktionen, Datenbankfelder) auf Englisch.
- **URLs** sind deutsch (`/admin/benutzer`, `/passwort-vergessen`).
- **Zeitdauern** werden in Minuten gespeichert (`…Minutes`), Stundenziele in ganzen Stunden (`…Hours`). Umrechnung nur in der Anzeige (`src/lib/utils.ts`).
- **Berechtigungen** werden ausschließlich serverseitig geprüft:
  - Seiten: `requireUser()` / `requirePermission("…")`
  - Server Actions: `assertPermission("…")` und bei Objekten zusätzlich `canManageModule` / `canViewStudentData`
  - Neue Berechtigungen werden in `src/lib/auth/permissions.ts` ergänzt.
- **Server Actions** liegen in `src/server/`. Hilfsfunktionen, die nicht vom Browser aufrufbar sein dürfen, gehören **nicht** in eine `"use server"`-Datei, sondern nach `src/lib/` (mit `import "server-only"`).
- **Wichtige Änderungen** werden mit `audit({...})` protokolliert.
- **UI:** vorhandene Komponenten aus `src/components/ui` verwenden; Farben nur über die Design-Tokens (`bg-surface`, `text-muted-foreground`, `bg-success-soft` …), damit der Dunkelmodus funktioniert.

## Datenbankänderungen

1. `prisma/schema.prisma` anpassen
2. `npm run db:migrate -- --name kurze_beschreibung` erzeugt eine Migration in `prisma/migrations/`
3. Migration mit committen. Bestehende Migrationen nie nachträglich ändern.
4. Ggf. `prisma/seed.ts` erweitern.
