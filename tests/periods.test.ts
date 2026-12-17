import { describe, expect, it } from "vitest";
import { PERIODS, periodLabel, periodRange, periodsOf } from "@/lib/periods";
import { unitsByKind } from "@/lib/module-kinds";
import { filterModules, parseModuleFilter } from "@/lib/module-filter";

describe("Schulstunden", () => {
  it("haben 11 Einheiten von 07:55 bis 17:25 mit Pausen", () => {
    expect(PERIODS).toHaveLength(11);
    expect(periodRange(1, 11)).toEqual({ time: "07:55", endTime: "17:25" });
    expect(periodRange(3, 7)).toEqual({ time: "09:50", endTime: "14:00" });
    expect(periodRange(7, 3)).toBeNull();
  });
  it("erkennen Uhrzeiten, die genau auf Schulstunden passen", () => {
    expect(periodsOf("09:50", "14:00")).toEqual({ first: 3, last: 7 });
    expect(periodsOf("09:50", "13:55")).toBeNull();
    expect(periodLabel(3, 7)).toBe("3.–7. Stunde");
    expect(periodLabel(5, 5)).toBe("5. Stunde");
  });
});

describe("Modulart", () => {
  it("zählt Einheiten je Art", () => {
    expect(unitsByKind([{ kind: "SOZIAL", durationMinutes: 50 }, { kind: "FACH", durationMinutes: 100 }, { kind: "FACH", durationMinutes: 100 }])).toEqual({ SOZIAL: 1, FACH: 4 });
  });
  it("lässt sich in der Modulwahl filtern", () => {
    const base = { number: 1, category: "SPORT", description: "", partner: null, location: "", teacherId: "t", coTeacherId: null, teacherName: "T", plannedMinutes: 60, startDate: "2026-10-01", endDate: "2026-12-01" };
    const mods = [{ ...base, id: "a", title: "A", kind: "SOZIAL" as const }, { ...base, id: "b", title: "B", kind: "FACH" as const }];
    const f = parseModuleFilter({ art: "SOZIAL" });
    expect(filterModules(mods, f, new Map(), () => 1).map((m) => m.id)).toEqual(["a"]);
    expect(parseModuleFilter({ art: "QUATSCH" }).art).toBeUndefined();
  });
});
