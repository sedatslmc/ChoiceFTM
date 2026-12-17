import { describe, expect, it } from "vitest";
import { coveredPeriods, nextModuleDay, rhythmOf, timeText, weekdayText } from "@/lib/rhythm";
import { zonedToUtc } from "@/lib/time";

const at = (day: string, time: string, minutes = 250) => ({ startsAt: zonedToUtc(day, time).getTime(), durationMinutes: minutes });

describe("Wann findet ein Modul statt?", () => {
  it("erkennt Wochentag und Schulstunden", () => {
    const r = rhythmOf([at("2027-03-05", "09:50"), at("2027-03-12", "09:50"), at("2027-03-19", "09:50")], zonedToUtc("2027-03-08", "12:00").getTime())!;
    expect(r.weekdays).toEqual([4]);
    expect(weekdayText(r)).toBe("jeden Freitag");
    expect(timeText(r)).toBe("3.–7. Stunde · 09:50–14:00");
    expect(r.next).toBe(zonedToUtc("2027-03-12", "09:50").getTime());
    expect(r.upcoming).toBe(2);
  });
  it("mehrere Wochentage, eigene Uhrzeit, einmalig", () => {
    const two = rhythmOf([at("2027-03-02", "12:00", 135), at("2027-03-05", "12:00", 135)], 0)!;
    expect(weekdayText(two)).toBe("dienstags und freitags");
    expect(timeText(two)).toBe("12:00–14:15 Uhr");
    expect(coveredPeriods("12:00", "14:15")).toEqual({ first: 5, last: 8 });
    expect(weekdayText(rhythmOf([at("2027-03-05", "07:55", 50)], 0)!)).toBe("am Freitag");
    expect(rhythmOf([], 0)).toBeNull();
  });
});

describe("Modultage", () => {
  it("schlägt den nächsten Dienstag oder Freitag vor", () => {
    expect(nextModuleDay("2026-12-14")).toBe("2026-12-15"); // Mo → Di
    expect(nextModuleDay("2026-12-15")).toBe("2026-12-15"); // Di
    expect(nextModuleDay("2026-12-16")).toBe("2026-12-18"); // Mi → Fr
    expect(nextModuleDay("2026-12-19")).toBe("2026-12-22"); // Sa → Di
  });
});
