import { describe, expect, it } from "vitest";
import { parseClasses, serializeClasses } from "@/lib/classes";

describe("Klassenliste", () => {
  it("trennt nach Zeile, Komma und Strichpunkt, ohne Doppelte, sortiert", () => {
    expect(parseClasses("2AHIT, 1AHIT\n10A;1AHIT\n  ")).toEqual(["1AHIT", "2AHIT", "10A"]);
  });
  it("leere Liste wird zu null", () => {
    expect(parseClasses(null)).toEqual([]);
    expect(serializeClasses(" , ")).toBeNull();
    expect(serializeClasses("3b,3a")).toBe("3a\n3b");
  });
});
