import { describe, expect, it } from "vitest";
import { generateSessions, totalMinutesOf } from "@/lib/services/schedule";
import { addMonths, utcToZoned, zonedToUtc } from "@/lib/time";

describe("Zeitzonen", () => {
  it("rechnet Ortszeit (Winter/Sommer) korrekt in UTC um", () => {
    expect(zonedToUtc("2027-01-12", "14:00").toISOString()).toBe("2027-01-12T13:00:00.000Z");
    expect(zonedToUtc("2026-09-15", "14:00").toISOString()).toBe("2026-09-15T12:00:00.000Z");
    expect(utcToZoned(new Date("2026-09-15T12:00:00Z"))).toEqual({ day: "2026-09-15", time: "14:00" });
  });

  it("begrenzt Monatssprünge auf das Monatsende", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
  });
});

describe("Terminmodelle", () => {
  const base = { startDate: "2026-09-15", startTime: "14:00", minutesPerSession: 120 };

  it("einmalige Veranstaltung", () => {
    const s = generateSessions({ ...base, scheduleType: "ONCE", endDate: "2027-06-30" });
    expect(s).toHaveLength(1);
    expect(totalMinutesOf(s)).toBe(120);
  });

  it("wöchentlich über vier Wochen (zeitlich begrenzter Workshop)", () => {
    const s = generateSessions({ ...base, scheduleType: "WEEKLY", endDate: "2026-10-06" });
    expect(s.map((x) => x.day)).toEqual(["2026-09-15", "2026-09-22", "2026-09-29", "2026-10-06"]);
    expect(totalMinutesOf(s)).toBe(480);
  });

  it("alle zwei Wochen, auch über die Zeitumstellung hinweg zur selben Ortszeit", () => {
    const s = generateSessions({ ...base, scheduleType: "BIWEEKLY", endDate: "2026-11-10" });
    expect(s.map((x) => x.day)).toEqual(["2026-09-15", "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10"]);
    expect(s.every((x) => utcToZoned(x.startsAt).time === "14:00")).toBe(true);
  });

  it("monatlich", () => {
    const s = generateSessions({ ...base, scheduleType: "MONTHLY", endDate: "2027-01-15" });
    expect(s).toHaveLength(5);
  });

  it("individuell erzeugt keine Termine automatisch", () => {
    expect(generateSessions({ ...base, scheduleType: "CUSTOM", endDate: "2027-01-15" })).toHaveLength(0);
  });

  it("abgesagte Termine zählen nicht zum Umfang", () => {
    expect(totalMinutesOf([{ durationMinutes: 90 }, { durationMinutes: 90, cancelled: true }])).toBe(90);
  });

  it("begrenzt die Anzahl erzeugter Termine", () => {
    const s = generateSessions({ ...base, scheduleType: "WEEKLY", endDate: "2030-01-01" });
    expect(s.length).toBe(60);
  });
});
