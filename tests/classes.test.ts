import { describe, expect, it } from "vitest";
import { classListError, gradeOf, nextClass, parseClasses, serializeClasses, standardClasses } from "@/lib/classes";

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

describe("Jahrgänge 3 bis 5", () => {
  it("liest den Jahrgang aus dem Namen", () => {
    expect(gradeOf("3aWF")).toBe(3);
    expect(gradeOf("5EHIT")).toBe(5);
    expect(gradeOf("WF")).toBeNull();
    expect(gradeOf(null)).toBeNull();
  });
  it("rückt eine Klasse auf, nach der 5. ist Schluss", () => {
    expect(nextClass("3aWF")).toBe("4aWF");
    expect(nextClass("4e")).toBe("5e");
    expect(nextClass("5aWF")).toBeNull();
    expect(nextClass("Gast")).toBeNull();
  });
  it("erlaubt nur 3. bis 5. Jahrgang mit je höchstens 5 Klassen", () => {
    expect(standardClasses()).toHaveLength(15);
    expect(classListError(standardClasses("WF"))).toBeNull();
    expect(classListError(["1aWF", "3aWF"])).toMatch(/1aWF/);
    expect(classListError(["3a", "3b", "3c", "3d", "3e", "3f"])).toMatch(/höchstens 5/);
  });
});
