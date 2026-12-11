import { describe, expect, it } from "vitest";
import {
  minutesBetween,
  canEnroll, canWithdraw, checkSeat, insufficientlyAssigned, isLive, isSuccessful, moduleFinished, openMinutes, parseDates,
  planSessions, quota, registrationStatus, semester2Start, semesterOf, sessionsOverlap, trafficLight,
  expectedMinutes, hourBalance, isOneDay, maxParallel, weeklyTargetMinutes, weekStart, withinParallelLimit,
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
  const free = { endDate: "2026-12-20", registrationStart: null, registrationEnd: null };
  const window = { endDate: "2026-12-20", registrationStart: 1000, registrationEnd: 2000 };
  it("ist ohne Zeitraum jederzeit offen, bis das Modul vorbei ist", () => {
    expect(registrationStatus(free, "2026-10-01")).toBe("open");
    expect(registrationStatus(free, "2026-12-20")).toBe("open");
    expect(registrationStatus(free, "2026-12-21")).toBe("ended");
  });
  it("folgt dem Zeitraum der Lehrperson, wenn einer gesetzt ist", () => {
    expect(registrationStatus(window, "2026-10-01", 500)).toBe("upcoming");
    expect(registrationStatus(window, "2026-10-01", 1500)).toBe("open");
    expect(registrationStatus(window, "2026-10-01", 2500)).toBe("closed");
    expect(canEnroll(window, "2026-10-01", 1500)).toBe(true);
    expect(canEnroll(window, "2026-10-01", 2500)).toBe(false);
  });
  it("Abmelden nur, solange keine Anwesenheit erfasst ist", () => {
    expect(canWithdraw(free, "2026-10-01", false)).toBe(true);
    expect(canWithdraw(free, "2026-10-01", true)).toBe(false);
  });
  it("prüft freie Plätze", () => {
    expect(checkSeat(35, 36).ok).toBe(true);
    expect(checkSeat(36, 36).ok).toBe(false);
  });
});

describe("Semester", () => {
  const year = { startDate: "2026-09-01", endDate: "2027-07-01", semester2Start: null };
  it("2. Semester beginnt ohne Angabe in der Mitte des Schuljahres", () => {
    expect(semester2Start(year)).toBe("2027-01-31");
    expect(semesterOf("2026-10-01", year)).toBe(1);
    expect(semesterOf("2027-02-15", year)).toBe(2);
  });
  it("nimmt den eingestellten Beginn", () => {
    expect(semesterOf("2027-02-01", { ...year, semester2Start: "2027-02-08" })).toBe(1);
    expect(semesterOf("2027-02-08", { ...year, semester2Start: "2027-02-08" })).toBe(2);
  });
});

describe("Live-Termin", () => {
  const s = { startsAt: 60 * 60000, durationMinutes: 90 };
  it("ist live ab 15 Minuten vor Beginn bis zum Ende", () => {
    expect(isLive(s, 40 * 60000)).toBe(false);
    expect(isLive(s, 45 * 60000)).toBe(true);
    expect(isLive(s, 150 * 60000)).toBe(true);
    expect(isLive(s, 151 * 60000)).toBe(false);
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

describe("Termindauer aus Von-bis-Uhrzeit", () => {
  it("rechnet die Minuten zwischen zwei Uhrzeiten", () => {
    expect(minutesBetween("12:00", "14:00")).toBe(120);
    expect(minutesBetween("12:00", "14:15")).toBe(135);
    expect(minutesBetween("14:00", "13:00")).toBeLessThan(0);
  });
});

describe("Zeitüberschneidung", () => {
  const at = (h: number, m = 0) => Date.UTC(2026, 9, 1, h, m);
  it("erkennt überlappende Termine, aber nicht direkt aufeinanderfolgende", () => {
    expect(sessionsOverlap({ startsAt: at(14), durationMinutes: 90 }, { startsAt: at(13, 30), durationMinutes: 90 })).toBe(true);
    expect(sessionsOverlap({ startsAt: at(14), durationMinutes: 60 }, { startsAt: at(15), durationMinutes: 60 })).toBe(false);
    expect(sessionsOverlap({ startsAt: at(14), durationMinutes: 120 }, { startsAt: at(14, 30), durationMinutes: 15 })).toBe(true);
  });
});

describe("Stundenkonto", () => {
  const year = { startDate: "2026-09-07", endDate: "2027-07-04", targetHours: 175 };
  it("verteilt das Jahresziel gleichmäßig (Soll bis heute)", () => {
    expect(expectedMinutes(year, "2026-09-01")).toBe(0);
    expect(expectedMinutes(year, "2027-07-04")).toBe(175 * 60);
    expect(expectedMinutes(year, "2028-01-01")).toBe(175 * 60);
    expect(weeklyTargetMinutes(year)).toBeGreaterThan(3.5 * 60);
    expect(weeklyTargetMinutes(year)).toBeLessThan(4.5 * 60);
  });
  it("Mehrstunden (z. B. 8 h Erste-Hilfe-Kurs) bleiben als Guthaben für die Folgewochen", () => {
    const after1Week = expectedMinutes(year, "2026-09-13");
    expect(hourBalance(8 * 60, after1Week)).toBeGreaterThan(3 * 60);
    // in der Folgewoche ohne Stunden: Guthaben schrumpft, ist aber noch da
    expect(hourBalance(8 * 60, expectedMinutes(year, "2026-09-17"))).toBeGreaterThan(0);
    // nach zwei Wochen ist es aufgebraucht (≈ 4 h pro Woche)
    expect(Math.abs(hourBalance(8 * 60, expectedMinutes(year, "2026-09-20")))).toBeLessThan(60);
  });
  it("Wochenbeginn ist Montag", () => {
    expect(weekStart("2026-12-11")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
  });
});

describe("Anmeldelimit (gleichzeitige Module)", () => {
  const sem = (a: string, b: string) => ({ firstDay: a, lastDay: b });
  const fourWeekly = [sem("2026-09-10", "2027-01-28"), sem("2026-09-11", "2027-01-29"), sem("2026-09-14", "2027-02-01"), sem("2026-10-01", "2026-12-17")];
  it("zählt mehrtägige Module, die zur selben Zeit laufen", () => {
    expect(maxParallel(fourWeekly)).toBe(4);
    expect(maxParallel([sem("2026-09-01", "2026-10-31"), sem("2026-11-01", "2026-12-31")])).toBe(1);
  });
  it("eintägige Kurse zählen nicht und gehen immer", () => {
    expect(isOneDay(sem("2026-11-20", "2026-11-20"))).toBe(true);
    expect(maxParallel([...fourWeekly, sem("2026-11-20", "2026-11-20")])).toBe(4);
    expect(withinParallelLimit(fourWeekly, sem("2026-11-20", "2026-11-20"), 4)).toBe(true);
  });
  it("blockiert ein fünftes gleichzeitiges Modul, erlaubt es aber danach", () => {
    expect(withinParallelLimit(fourWeekly.slice(0, 3), sem("2026-10-05", "2026-12-14"), 4)).toBe(true);
    expect(withinParallelLimit(fourWeekly, sem("2026-10-05", "2026-12-14"), 4)).toBe(false);
    // nach Ende des 4. Moduls ist wieder Platz
    expect(withinParallelLimit(fourWeekly, sem("2026-12-18", "2027-01-20"), 4)).toBe(true);
  });
  it("zählt nur im Zeitraum des neuen Moduls", () => {
    // A und B laufen nur im September parallel; das neue Modul beginnt im Oktober
    const booked = [sem("2026-09-01", "2026-09-30"), sem("2026-09-01", "2026-12-31"), sem("2026-09-15", "2026-09-29")];
    expect(withinParallelLimit(booked, sem("2026-10-01", "2026-12-01"), 2)).toBe(true);
    expect(withinParallelLimit(booked, sem("2026-09-20", "2026-12-01"), 2)).toBe(false);
  });
});
