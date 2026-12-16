import { describe, expect, it } from "vitest";
import { findTeacher, formatLessons, parseLessons } from "@/lib/lessons";
import { weekLessons } from "@/lib/timetable";

describe("Normaler Unterricht", () => {
  it("liest eine Zeile pro Block", () => {
    const { lessons, errors } = parseLessons("Fr 7:45 - 11:30\nmo 07.45–12:25 Werkstätte (Berger)\n\nMittwoch 13:15 bis 15:30 Labor ( Anna Lang )");
    expect(errors).toEqual([]);
    expect(lessons).toEqual([
      { weekday: 0, startsAt: "07:45", endsAt: "12:25", subject: "Werkstätte", teacher: "Berger", line: 2 },
      { weekday: 2, startsAt: "13:15", endsAt: "15:30", subject: "Labor", teacher: "Anna Lang", line: 4 },
      { weekday: 4, startsAt: "07:45", endsAt: "11:30", subject: "Unterricht", teacher: null, line: 1 },
    ]);
  });

  it("findet Lehrpersonen über den Nachnamen und schreibt sie zurück", () => {
    const people = [
      { id: "1", firstName: "Katharina", lastName: "Berger" },
      { id: "2", firstName: "Anna", lastName: "Lang" },
      { id: "3", firstName: "Max", lastName: "Lang" },
    ];
    expect(findTeacher(people, "berger")).toEqual(people[0]);
    expect(findTeacher(people, "Lang")).toBe("ambiguous");
    expect(findTeacher(people, "anna  lang")).toEqual(people[1]);
    expect(findTeacher(people, "Müller")).toBeNull();
    const text = formatLessons(
      [
        { weekday: 4, startsAt: "07:45", endsAt: "11:30", subject: "Unterricht", teacher: null },
        { weekday: 0, startsAt: "07:45", endsAt: "09:25", subject: "Mathematik", teacher: people[0]! },
        { weekday: 1, startsAt: "07:45", endsAt: "08:35", subject: "Deutsch", teacher: people[2]! },
      ],
      people,
    );
    expect(text).toBe("Mo 07:45-09:25 Mathematik (Berger)\nDi 07:45-08:35 Deutsch (Max Lang)\nFr 07:45-11:30");
  });

  it("meldet fehlerhafte Zeilen mit Nummer", () => {
    const { errors } = parseLessons("Mo 07:45-12:25\nXy 08:00-09:00\nDi 12:00-11:00\nFr 25:00-26:00");
    expect(errors).toHaveLength(3);
    expect(errors[0]).toMatch(/^Zeile 2/);
    expect(errors[1]).toMatch(/Ende muss nach dem Beginn/);
  });

  it("legt den Unterricht nur innerhalb des Schuljahres in die Woche", () => {
    const lessons = [{ weekday: 0, startsAt: "07:45", endsAt: "12:25", subject: "Unterricht" }, { weekday: 4, startsAt: "07:45", endsAt: "11:30", subject: "Unterricht" }];
    const year = { startDate: "2026-09-07", endDate: "2027-07-02" };
    expect(weekLessons("2026-12-14", lessons, year).map((l) => [l.day, l.startMin, l.endMin])).toEqual([["2026-12-14", 465, 745], ["2026-12-18", 465, 690]]);
    // Woche mit Schulbeginn am Montag 7.9.: der Montag davor liegt außerhalb
    expect(weekLessons("2026-08-31", lessons, year)).toEqual([]);
    expect(weekLessons("2026-12-14", lessons, null)).toEqual([]);
  });
});
