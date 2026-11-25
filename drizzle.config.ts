import { defineConfig } from "drizzle-kit";

// Erzeugt SQL-Migrationen aus src/db/schema.ts nach ./drizzle.
// Angewendet werden sie mit Wrangler (siehe package.json: db:migrate:*).
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
