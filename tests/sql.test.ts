import { describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/d1";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { col } from "@/db/sql";

describe("col", () => {
  const db = drizzle({} as never, { schema });
  const { modules: m, moduleSessions: s } = schema;

  it("qualifiziert äußere Spalten in korrelierten Unterabfragen", () => {
    const q = db
      .select({ id: m.id, n: sql`(select count(*) from ${s} where ${s.moduleId} = ${col(m.id)})` })
      .from(m)
      .toSQL().sql;
    expect(q).toContain(`= "modules"."id")`);
  });

  it("ohne col würde drizzle die Spalte unqualifiziert lassen", () => {
    const q = db
      .select({ id: m.id, n: sql`(select count(*) from ${s} where ${s.moduleId} = ${m.id})` })
      .from(m)
      .toSQL().sql;
    expect(q).toContain(`"module_id" = "id"`);
  });
});
