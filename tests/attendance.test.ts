import { describe, expect, it } from "vitest";
import { attendanceQuota, countStatuses, creditedMinutes, trafficLight } from "@/lib/attendance-rules";

const limits = { greenMin: 80, yellowMin: 60, minSessions: 3 };

describe("Anwesenheit", () => {
  it("rechnet nur bei Anwesenheit Minuten an", () => {
    expect(creditedMinutes("PRESENT", 90)).toBe(90);
    expect(creditedMinutes("ABSENT", 90)).toBe(0);
    expect(creditedMinutes("EXCUSED", 90)).toBe(0);
  });
  it("lässt entschuldigte Fehlzeiten bei der Quote außen vor", () => {
    expect(attendanceQuota({ present: 4, absent: 1, excused: 5 })).toBe(80);
    expect(attendanceQuota({ present: 0, absent: 0, excused: 2 })).toBeNull();
  });
  it("zählt Status", () => expect(countStatuses(["PRESENT", "ABSENT", "PRESENT", "EXCUSED"])).toEqual({ present: 2, absent: 1, excused: 1 }));
});

describe("Ampel", () => {
  it("ist grau bei zu wenigen Terminen", () => expect(trafficLight({ present: 2, absent: 0, excused: 0 }, limits)).toBe("GREY"));
  it("ist grün ab 80 %", () => expect(trafficLight({ present: 4, absent: 1, excused: 0 }, limits)).toBe("GREEN"));
  it("ist gelb von 60 bis unter 80 %", () => {
    expect(trafficLight({ present: 3, absent: 2, excused: 0 }, limits)).toBe("YELLOW");
    expect(trafficLight({ present: 7, absent: 3, excused: 0 }, limits)).toBe("YELLOW");
  });
  it("ist rot unter 60 %", () => expect(trafficLight({ present: 1, absent: 2, excused: 0 }, limits)).toBe("RED"));
  it("nutzt die Grenzwerte des Schuljahres", () => expect(trafficLight({ present: 3, absent: 2, excused: 0 }, { ...limits, greenMin: 60 })).toBe("GREEN"));
});
