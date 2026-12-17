import { describe, expect, it } from "vitest";
import { easter, freeDays, officialSchoolYear, parseFreeDays, semesterBounds, semesterDates } from "@/lib/school-calendar";

describe("Schulkalender Vorarlberg", () => {
  it("berechnet Ostern", () => {
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2027)).toBe("2027-03-28");
  });
  it("kennt die Ferien 2026/27 (wie oesterreich.gv.at)", () => {
    const f = freeDays("2026-09-14", "2027-07-09");
    expect(f.get("2026-10-27")).toBe("Herbstferien");
    expect(f.get("2026-10-26")).toBe("Nationalfeiertag");
    expect(f.get("2026-12-08")).toBe("Mariä Empfängnis");
    expect(f.get("2027-01-06")).toBe("Weihnachtsferien");
    expect(f.get("2027-01-07")).toBeUndefined();
    // Fasching am 9.2.2027 → Semesterferien eine Woche später
    expect(f.get("2027-02-09")).toBeUndefined();
    expect(f.get("2027-02-15")).toBe("Semesterferien");
    expect(f.get("2027-02-20")).toBe("Semesterferien");
    expect(f.get("2027-03-19")).toBe("Hl. Josef (Landespatron)");
    expect(f.get("2027-03-20")).toBe("Osterferien");
    expect(f.get("2027-03-29")).toBe("Osterferien");
    expect(f.get("2027-05-06")).toBe("Christi Himmelfahrt");
    expect(f.get("2027-05-17")).toBe("Pfingstferien");
    expect(f.get("2027-05-27")).toBe("Fronleichnam");
  });
  it("Semesterferien 2026 in der 2. Februarwoche", () => {
    expect(freeDays("2026-02-01", "2026-02-28").get("2026-02-09")).toBe("Semesterferien");
  });
  it("liest eigene schulfreie Tage", () => {
    const r = parseFreeDays("30.11.2026 Schulautonom\n2027-04-12 - 2027-04-13 Skitage\nquatsch");
    expect(r.days.map((d) => d.day)).toEqual(["2026-11-30", "2027-04-12", "2027-04-13"]);
    expect(r.days[0]!.label).toBe("Schulautonom");
    expect(r.invalid).toEqual(["quatsch"]);
  });
  it("plant jeden Dienstag im 1. Semester ohne Ferien", () => {
    const year = { startDate: "2026-09-14", endDate: "2027-07-09", semester2Start: "2027-02-22" };
    const b = semesterBounds(year, 1);
    expect(b).toEqual({ from: "2026-09-14", to: "2027-02-12" });
    const { dates, skipped } = semesterDates(b, 1, "30.11.2026\n01.12.2026 Schulautonom");
    expect(dates[0]).toBe("2026-09-15");
    expect(dates).not.toContain("2026-10-27");
    expect(dates).not.toContain("2026-12-08");
    expect(dates).not.toContain("2026-12-29");
    expect(dates).not.toContain("2027-01-05");
    expect(dates).not.toContain("2026-12-01");
    expect(dates.at(-1)).toBe("2027-02-09"); // 16.2. liegt in den Semesterferien
    expect(skipped.map((s) => s.label)).toContain("Herbstferien");
    // ab heute
    expect(semesterDates(b, 4, null, "2026-12-17").dates[0]).toBe("2026-12-18");
  });
});

describe("Eckdaten laut Bildungsministerium", () => {
  it("2026/27 und 2025/26 in Vorarlberg", () => {
    // Sommerferien 2027 ab 10.7., Semesterferien 15.–20.2.2027, Schulbeginn 14.9.2026
    expect(officialSchoolYear(2026)).toEqual({ start: "2026-09-14", sem1End: "2027-02-12", sem2Start: "2027-02-22", end: "2027-07-09" });
    // Sommerferien 2026 ab 11.7., Semesterferien 9.–14.2.2026, Schulbeginn 8.9.2025
    expect(officialSchoolYear(2025)).toEqual({ start: "2025-09-08", sem1End: "2026-02-06", sem2Start: "2026-02-16", end: "2026-07-10" });
  });
});
