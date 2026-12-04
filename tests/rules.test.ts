import { describe, expect, it } from "vitest";
import {
  canStudentChange, checkSeat, insufficientlyAssigned, isSuccessful, moduleFinished, openMinutes, parseDates, planSessions,
  quota, registrationStatus, trafficLight,
} from "@/lib/rules";
import { utcToZoned } from "@/lib/time";

describe("Stunden und Quote", () => {
  it("offene Stunden = Ziel − absolviert, nie negativ", () => {
    expect(openMinutes(175, 100 * 60)).toBe(75 * 60);
    expect(openMinutes(175, 200 * 60)).toBe(0);
  });
  it("Quote = besucht ÷ stattgefunden × 100, null ohne Termin", () => {
    expect(quota(90, 120)).toBe(75);
    expect(quota(0, 0)).toBeNull();
  });
  it("Ampel: grün ab 80, gelb ab 60, rot darunter, neutral ohne Termin", () => {
    expect(trafficLight(100)).toBe("green");
    expect(trafficLight(80)).toBe("green");
    expect(trafficLight(79)).toBe("yellow");
    expect(trafficLight(60)).toBe("yellow");
    expect(trafficLight(59)).toBe("red");
    expect(trafficLight(null)).toBe("neutral");
  });
  it("erfolgreich nur bei abgeschlossenem Modul und Quote ≥ 80", () => {
    expect(isSuccessful(85, true)).toBe(true);
    expect(isSuccessful(85, false)).toBe(false);
    expect(isSuccessful(79, true)).toBe(false);
    expect(isSuccessful(null, true)).toBe(false);
    expect(moduleFinished(1000, 2000)).toBe(true);
    expect(moduleFinished(3000, 2000)).toBe(false);
    expect(moduleFinished(null)).toBe(false);
  });
  it("zu wenig zugeteilt, wenn gebuchte Stunden unter dem Ziel liegen", () => {
    expect(insufficientlyAssigned(174 * 60, 175)).toBe(true);
    expect(insufficientlyAssigned(175 * 60, 175)).toBe(false);
  });
});

describe("Anmeldung", () => {
  const w = { registrationStart: 1000, registrationEnd: 2000 };
  it("ist nur im Zeitraum offen", () => {
    expect(registrationStatus({ registrationStart: null, registrationEnd: null })).toBe("not-set");
    expect(registrationStatus(w, 500)).toBe("upcoming");
    expect(registrationStatus(w, 1500)).toBe("open");
    expect(registrationStatus(w, 2500)).toBe("closed");
    expect(canStudentChange(w, 1500)).toBe(true);
    expect(canStudentChange(w, 2500)).toBe(false);
  });
  it("prüft freie Plätze", () => {
    expect(checkSeat(35, 36).ok).toBe(true);
    expect(checkSeat(36, 36).ok).toBe(false);
  });
});

describe("Termine erzeugen", () => {
  it("einmalig: ein Termin in Schulzeit", () => {
    const [d] = planSessions({ schedule: "ONCE", startDate: "2026-10-06", endDate: "2026-12-01", time: "14:00", durationMinutes: 90 });
    expect(utcToZoned(d!)).toEqual({ day: "2026-10-06", time: "14:00" });
  });
  it("wöchentlich bis zum Ende, auch über die Zeitumstellung", () => {
    const list = planSessions({ schedule: "WEEKLY", startDate: "2026-10-13", endDate: "2026-11-03", time: "14:00", durationMinutes: 90 });
    expect(list.map((d) => utcToZoned(d))).toEqual([
      { day: "2026-10-13", time: "14:00" },
      { day: "2026-10-20", time: "14:00" },
      { day: "2026-10-27", time: "14:00" },
      { day: "2026-11-03", time: "14:00" },
    ]);
  });
  it("wöchentlich höchstens 60 Termine", () => {
    expect(planSessions({ schedule: "WEEKLY", startDate: "2026-01-01", endDate: "2030-01-01", time: "08:00", durationMinutes: 45 })).toHaveLength(60);
  });
  it("individuell: sortiert und ohne Doppelte", () => {
    const list = planSessions({ schedule: "CUSTOM", startDate: "2026-10-01", endDate: "2026-10-01", time: "09:00", durationMinutes: 60, dates: ["2026-10-08", "2026-10-01", "2026-10-08"] });
    expect(list.map((d) => utcToZoned(d).day)).toEqual(["2026-10-01", "2026-10-08"]);
  });
  it("liest Datumslisten in ISO- und deutschem Format", () => {
    expect(parseDates("2026-10-01, 8.10.2026\n15.10.2026; 2026-02-30 morgen")).toEqual({
      dates: ["2026-10-01", "2026-10-08", "2026-10-15"],
      invalid: ["2026-02-30", "morgen"],
    });
  });
});
