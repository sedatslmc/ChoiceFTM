/**
 * Bündelt die SQL-Migrationen aus `drizzle/` in ein TypeScript-Modul, damit der
 * Worker sie beim ersten Aufruf selbst anwenden kann (src/db/migrate.ts).
 * Wird von `npm run db:generate` automatisch ausgeführt.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

export function readMigrations(dir = "drizzle") {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort()
    .map((file) => ({ name: file, sql: readFileSync(`${dir}/${file}`, "utf8") }));
}

export function renderModule(migrations: { name: string; sql: string }[]) {
  return `// Automatisch erzeugt von scripts/bundle-migrations.ts – nicht von Hand bearbeiten.
export const MIGRATIONS: { name: string; sql: string }[] = ${JSON.stringify(migrations, null, 2)};
`;
}

if (process.argv[1]?.endsWith("bundle-migrations.ts")) {
  const migrations = readMigrations();
  writeFileSync("src/db/migrations.generated.ts", renderModule(migrations));
  console.log(`${migrations.length} Migrationen gebündelt → src/db/migrations.generated.ts`);
}
