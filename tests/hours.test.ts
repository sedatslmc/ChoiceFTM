import { describe, expect, it } from "vitest";
import { computeHourSummary } from "@/lib/services/hour-summary";

const base = { targetHours: 175, supportCountsToTarget: true, adjustmentMinutes: 0, plannedByKind: [] };

describe("Stundenberechnung", () => {
  it("Beispiel der Spezifikation: 112 von 175 Stunden", () => {
    const s = computeHourSummary({ ...base, attendedByKind: [{ kind: "ELECTIVE", minutes: 112 * 60 }] });
    expect(s.completedMinutes).toBe(112 * 60);
    expect(s.openMinutes).toBe(63 * 60);
    expect(s.percent).toBe(64);
    expect(s.surplusMinutes).toBe(0);
  });

  it("geplante Stunden (108 h aus drei Modulen) zählen nicht als absolviert", () => {
    const s = computeHourSummary({
      ...base,
      attendedByKind: [],
      plannedByKind: [{ kind: "ELECTIVE", minutes: (40 + 60 + 8) * 60 }],
    });
    expect(s.plannedMinutes).toBe(108 * 60);
    expect(s.completedMinutes).toBe(0);
  });

  it("Förderstunde wird nur angerechnet, wenn konfiguriert", () => {
    const attendedByKind = [
      { kind: "ELECTIVE", minutes: 600 },
      { kind: "SUPPORT", minutes: 120 },
    ];
    expect(computeHourSummary({ ...base, attendedByKind }).completedMinutes).toBe(720);
    expect(computeHourSummary({ ...base, supportCountsToTarget: false, attendedByKind }).completedMinutes).toBe(600);
  });

  it("berücksichtigt manuelle Korrekturen und Überschuss", () => {
    const s = computeHourSummary({
      ...base,
      targetHours: 10,
      attendedByKind: [{ kind: "ELECTIVE", minutes: 600 }],
      adjustmentMinutes: 90,
    });
    expect(s.surplusMinutes).toBe(90);
    expect(s.openMinutes).toBe(0);
    expect(s.percent).toBe(100);
  });
});
