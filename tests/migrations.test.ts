import { describe, expect, it } from "vitest";
import { MIGRATIONS } from "@/db/migrations.generated";
import { readMigrations } from "../scripts/bundle-migrations";

describe("gebündelte Migrationen", () => {
  it("entsprechen den SQL-Dateien in drizzle/ (sonst: npm run db:generate)", () => {
    expect(MIGRATIONS).toEqual(readMigrations());
  });
});
