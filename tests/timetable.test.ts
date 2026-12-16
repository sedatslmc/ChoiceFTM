import { describe, expect, it } from "vitest";
import { defaultWeek, hourRange, isoWeek, mondayOf, placeSessions, visibleDays, weekFromParam } from "@/lib/timetable";
import { zonedToUtc } from "@/lib/time";

const at = (day: string, time: string) => zonedToUtc(day, time).getTime();

describe("Stundenplan", () => {
  it("findet den Montag und die Kalenderwoche", () => {
    expect(mondayOf("2026-12-16")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(isoWeek("2026-12-14")).toBe(51);
    expect(isoWeek("2027-01-04")).toBe(1);
    expect(isoWeek("2026-12-28")).toBe(53);
  });

  it("zeigt am Wochenende schon die kommende Woche", () => {
    expect(defaultWeek("2026-12-18")).toBe("2026-12-14");
    expect(defaultWeek("2026-12-19")).toBe("2026-12-21");
    expect(weekFromParam("2026-12-24", "2026-12-16")).toBe("2026-12-21");
    expect(weekFromParam("quatsch", "2026-12-16")).toBe("2026-12-14");
  });

  it("legt Termine auf Tage und überlappende nebeneinander", () => {
    const placed = placeSessions("2026-12-14", [
      { id: "a", startsAt: at("2026-12-14", "08:00"), durationMinutes: 120 },
      { id: "b", startsAt: at("2026-12-14", "09:00"), durationMinutes: 60 },
      { id: "c", startsAt: at("2026-12-14", "10:00"), durationMinutes: 60 }, // beginnt nach a und b: volle Breite
      { id: "d", startsAt: at("2026-12-14", "13:00"), durationMinutes: 45 },
      { id: "e", startsAt: at("2026-12-16", "14:30"), durationMinutes: 90 },
      { id: "x", startsAt: at("2026-12-22", "08:00"), durationMinutes: 60 }, // andere Woche
    ]);
    const by = Object.fromEntries(placed.map((p) => [p.id, p]));
    expect(placed.map((p) => p.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect([by.a!.col, by.a!.cols]).toEqual([0, 2]);
    expect([by.b!.col, by.b!.cols]).toEqual([1, 2]);
    expect([by.c!.col, by.c!.cols]).toEqual([0, 1]);
    expect([by.d!.col, by.d!.cols]).toEqual([0, 1]);
    expect([by.e!.dayIndex, by.e!.startMin, by.e!.endMin]).toEqual([2, 870, 960]);
  });

  it("passt Zeitraum und Wochenende an die Termine an", () => {
    expect(hourRange([])).toEqual({ from: 480, to: 960 });
    expect(hourRange([{ startMin: 7 * 60 + 30, endMin: 18 * 60 + 15 }])).toEqual({ from: 420, to: 1140 });
    // nur Nachmittag: beginnt bei 13 Uhr, mindestens 6 Stunden
    expect(hourRange([{ startMin: 13 * 60 + 10, endMin: 15 * 60 }])).toEqual({ from: 780, to: 1140 });
    // spät am Abend: Platz wird nach vorne ergänzt
    expect(hourRange([{ startMin: 19 * 60, endMin: 21 * 60 }])).toEqual({ from: 900, to: 1260 });
    expect(visibleDays([{ dayIndex: 2 }])).toBe(5);
    expect(visibleDays([{ dayIndex: 5 }])).toBe(6);
    expect(visibleDays([{ dayIndex: 6 }])).toBe(7);
  });
});

describe("Wahlmodul-Tag", () => {
  it("schlägt den nächsten Freitag vor", async () => {
    const { nextFriday } = await import("@/lib/timetable");
    expect(nextFriday("2026-12-16")).toBe("2026-12-18");
    expect(nextFriday("2026-12-18")).toBe("2026-12-18");
    expect(nextFriday("2026-12-19")).toBe("2026-12-25");
  });
});
