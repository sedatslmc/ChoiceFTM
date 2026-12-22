import { describe, expect, it } from "vitest";
import {
  minutesBetween,
  canEnroll, checkSeat, creditedMinutes, LESSON_MINUTES, targetMinutes, defaultRegistrationWindow, insufficientlyAssigned, isLive, isSuccessful, moduleFinished, openMinutes, parseDates,
  planSessions, quota, registrationStatus, semester2Start, semesterNumbers, semesterOf, sessionsOverlap, trafficLight,
  isOneDay, maxParallel, withinParallelLimit, UNDO_ENROLL_MINUTES, undoEnrollDeadline, LATE_ENROLL_DAYS_BEFORE,
} from "@/lib/rules";
import { utcToZoned } from "@/lib/time";

describe("Stunden und Quote", () => {
  it("offene Stunden = Ziel − absolviert, nie negativ", () => {
    expect(openMinutes(175, 100 * 50)).toBe(75 * 50);
    expect(openMinutes(175, 200 * 50)).toBe(0);
  });
  it("eine Stunde ist eine Unterrichtsstunde zu 50 Minuten, Pausen im Termin zählen nicht extra", () => {
    expect(LESSON_MINUTES).toBe(50);
    expect(targetMinutes(175)).toBe(8750);
    expect(creditedMinutes(50)).toBe(50);
    expect(creditedMinutes(110)).toBe(100); // 8.–9. Stunde mit 10 Minuten Pause
    expect(creditedMinutes(205)).toBe(200); // 8.–11. Stunde
    expect(creditedMinutes(20)).toBe(50); // mindestens eine Stunde
    expect(creditedMinutes(0)).toBe(0);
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
    expect(insufficientlyAssigned(174 * 50, 175)).toBe(true);
    expect(insufficientlyAssigned(175 * 50, 175)).toBe(false);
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
  it("erlaubt nach dem Zeitraum eine Nachmeldung bis 3 Tage vor dem ersten Termin", () => {
    const day = 86_400_000;
    const late = { ...window, firstSession: 10 * day };
    expect(LATE_ENROLL_DAYS_BEFORE).toBe(3);
    expect(registrationStatus(late, "2026-10-01", 2500)).toBe("late");
    expect(canEnroll(late, "2026-10-01", 7 * day - 1)).toBe(true);
    expect(registrationStatus(late, "2026-10-01", 7 * day)).toBe("closed");
    expect(canEnroll(late, "2026-10-01", 8 * day)).toBe(false);
    expect(registrationStatus({ ...window, firstSession: null }, "2026-10-01", 2500)).toBe("closed");
  });
  it("schlägt 2 Wochen vor dem Beginn bis zum Vortag als Anmeldezeitraum vor", () => {
    expect(defaultRegistrationWindow("2027-02-12")).toEqual({ from: "2027-01-29", until: "2027-02-11" });
    expect(defaultRegistrationWindow("2026-09-01")).toEqual({ from: "2026-08-18", until: "2026-08-31" });
  });
  it("prüft freie Plätze", () => {
    expect(checkSeat(35, 36).ok).toBe(true);
    expect(checkSeat(36, 36).ok).toBe(false);
  });
});

describe("Semester", () => {
  const year = { startDate: "2026-09-01", endDate: "2027-07-01", semester2Start: null };
  it("2. Semester beginnt ohne Angabe nach den Semesterferien (laut Bildungsministerium)", () => {
    expect(semester2Start(year)).toBe("2027-02-22");
    expect(semesterOf("2026-10-01", year)).toBe(1);
    expect(semesterOf("2027-02-22", year)).toBe(2);
    // Schuljahr ganz außerhalb der offiziellen Daten: Mitte
    expect(semester2Start({ startDate: "2030-03-01", endDate: "2030-05-01", semester2Start: null })).toBe("2030-04-01");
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

describe("Anmelde-Semester", () => {
  it("wechselt 4 Wochen vor dem 2. Semester auf das 2. Semester", async () => {
    const { enrollmentSemester } = await import("@/lib/rules");
    const year = { startDate: "2026-09-07", endDate: "2027-07-02", semester2Start: "2027-02-15" };
    expect(enrollmentSemester("2026-09-01", year)).toBe(1);
    expect(enrollmentSemester("2027-01-17", year)).toBe(1);
    expect(enrollmentSemester("2027-01-18", year)).toBe(2);
    expect(enrollmentSemester("2027-03-01", year)).toBe(2);
  });
});

describe("Module je Semester", () => {
  it("ganzjährige Module zählen für beide Semester", async () => {
    const { runsInSemester } = await import("@/lib/rules");
    const year = { startDate: "2026-09-07", endDate: "2027-07-02", semester2Start: "2027-02-15" };
    expect(runsInSemester({ startDate: "2026-10-01", endDate: "2027-04-01" }, 2, year)).toBe(true);
    expect(runsInSemester({ startDate: "2026-10-01", endDate: "2027-01-30" }, 2, year)).toBe(false);
    expect(runsInSemester({ startDate: "2027-02-19", endDate: "2027-06-01" }, 1, year)).toBe(false);
  });
});

describe("undoEnrollDeadline", () => {
  const min = 60_000;
  it("bis zum Ende des Anmeldezeitraums abmelden", () => {
    // Anmeldung vor einem Tag, Zeitraum endet in 2 Stunden
    expect(undoEnrollDeadline(0, 26 * 60 * min, 24 * 60 * min, 24 * 60 * min)).toEqual({ until: 26 * 60 * min, windowEnd: 26 * 60 * min });
  });
  it("nach dem Zeitraum nur noch kurz nach der Anmeldung", () => {
    expect(UNDO_ENROLL_MINUTES).toBe(5);
    expect(undoEnrollDeadline(1000 * min, 500 * min, 1001 * min, 1001 * min)).toEqual({ until: 1005 * min, windowEnd: null });
    expect(undoEnrollDeadline(1000 * min, 500 * min, 1006 * min, 1006 * min)).toBeNull();
    // Ohne Anmeldezeitraum ebenso
    expect(undoEnrollDeadline(1000 * min, null, 1006 * min, 1006 * min)).toBeNull();
  });
  it("Demo-Uhr verschiebt nur den Anmeldezeitraum, nicht die 5 Minuten", () => {
    // Schul-Uhr 1 Tag voraus: Zeitraum endet in 1 Stunde Schulzeit → 1 Stunde echte Zeit
    const day = 24 * 60 * min;
    expect(undoEnrollDeadline(0, day + 60 * min, day, 0)).toEqual({ until: 60 * min, windowEnd: day + 60 * min });
  });
});

describe("Modulnummern", () => {
  const year = { startDate: "2026-09-14", endDate: "2027-07-09", semester2Start: "2027-02-22" };
  it("beginnen in jedem Semester bei 1 und folgen der Reihenfolge des Anlegens", () => {
    const n = semesterNumbers(
      [
        { id: "d", number: 109, startDate: "2026-09-18" },
        { id: "a", number: 2, startDate: "2027-02-23" },
        { id: "c", number: 108, startDate: "2026-09-15" },
        { id: "b", number: 7, startDate: "2027-02-26" },
      ],
      year,
    );
    expect(n.get("c")).toEqual({ semester: 1, number: 1 });
    expect(n.get("d")).toEqual({ semester: 1, number: 2 });
    expect(n.get("a")).toEqual({ semester: 2, number: 1 });
    expect(n.get("b")).toEqual({ semester: 2, number: 2 });
  });
});
