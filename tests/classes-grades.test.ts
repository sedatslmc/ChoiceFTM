import { describe, expect, it } from "vitest";
import { gradeAllowed, gradesLabel, parseGrades, serializeGrades } from "@/lib/classes";

describe("Klassenstufen eines Moduls", () => {
  it("liest und speichert nur 3, 4 und 5; alle drei = keine Beschränkung", () => {
    expect(parseGrades("5")).toEqual([5]);
    expect(parseGrades("4,3,x,7")).toEqual([3, 4]);
    expect(parseGrades("3,4,5")).toEqual([]);
    expect(serializeGrades(["4", "3"])).toBe("3,4");
    expect(serializeGrades("3,4,5")).toBeNull();
    expect(serializeGrades(null)).toBeNull();
  });

  it("lässt nur passende Klassen zu", () => {
    expect(gradeAllowed(null, "3aWF")).toBe(true);
    expect(gradeAllowed(null, null)).toBe(true);
    expect(gradeAllowed("5", "5cWF")).toBe(true);
    expect(gradeAllowed("5", "4aWF")).toBe(false);
    expect(gradeAllowed("5", null)).toBe(false);
    expect(gradeAllowed("3,4", "4a")).toBe(true);
  });

  it("beschreibt die Beschränkung", () => {
    expect(gradesLabel(null)).toBeNull();
    expect(gradesLabel("5")).toBe("5. Klasse");
    expect(gradesLabel("3,4")).toBe("3. und 4. Klasse");
  });
});
