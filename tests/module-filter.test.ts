import { describe, expect, it } from "vitest";
import { filterModules, hasFilter, normalize, parseModuleFilter, type FilterableModule } from "@/lib/module-filter";

const base: Omit<FilterableModule, "id" | "number" | "title" | "category"> = {
  description: "",
  partner: null,
  location: "",
  teacherId: "t1",
  coTeacherIds: [],
  teacherName: "Thomas Lehrer",
  plannedMinutes: 20 * 60,
  startDate: "2026-09-20",
  endDate: "2027-01-30",
};
const modules: FilterableModule[] = [
  { ...base, id: "m1", number: 1, title: "Nachhilfe Mathematik", category: "NACHHILFE", location: "R105" },
  { ...base, id: "m2", number: 2, title: "Nachhilfe Englisch", category: "NACHHILFE", teacherId: "t2", teacherName: "Sabine Winkler", plannedMinutes: 12 * 60 },
  { ...base, id: "m3", number: 3, title: "Erste-Hilfe-Kurs (16 h)", category: "GESUNDHEIT", partner: "Rotes Kreuz", coTeacherIds: ["t2"], plannedMinutes: 16 * 60 },
  { ...base, id: "m4", number: 4, title: "Fußball-AG", category: "SPORT", plannedMinutes: 45 * 60, endDate: "2027-06-20" },
];
const days = new Map([
  ["m1", new Set(["2026-10-05"])],
  ["m3", new Set(["2026-10-05", "2026-10-19"])],
]);
const semester = (day: string) => (day >= "2027-02-10" ? 2 : 1) as 1 | 2;
const ids = (f: Parameters<typeof filterModules>[1]) => filterModules(modules, f, days, semester).map((m) => m.id);

describe("Modulfilter", () => {
  it("liest nur gültige Parameter", () => {
    expect(parseModuleFilter({ q: "  mathe ", kategorie: "NACHHILFE", datum: "2026-10-05", dauer: "kurz" })).toEqual({
      q: "mathe",
      kategorie: "NACHHILFE",
      lehrkraft: undefined,
      datum: "2026-10-05",
      dauer: "kurz",
    });
    expect(parseModuleFilter({ kategorie: "QUATSCH", datum: "5.10.", dauer: "ewig" })).toEqual({
      q: undefined,
      kategorie: undefined,
      lehrkraft: undefined,
      datum: undefined,
      dauer: undefined,
    });
    expect(hasFilter(parseModuleFilter({}))).toBe(false);
  });

  it("filtert nach Kategorie Nachhilfe", () => {
    expect(ids({ kategorie: "NACHHILFE" })).toEqual(["m1", "m2"]);
  });

  it("filtert nach Lehrkraft, auch als 2. Lehrperson", () => {
    expect(ids({ lehrkraft: "t2" })).toEqual(["m2", "m3"]);
  });

  it("filtert nach Termin an einem Datum", () => {
    expect(ids({ datum: "2026-10-05" })).toEqual(["m1", "m3"]);
    expect(ids({ datum: "2026-10-19" })).toEqual(["m3"]);
  });

  it("filtert nach Dauer (Stundenumfang und Laufzeit)", () => {
    expect(ids({ dauer: "kurz" })).toEqual(["m2"]);
    expect(ids({ dauer: "mittel" })).toEqual(["m1", "m3"]);
    expect(ids({ dauer: "lang" })).toEqual(["m4"]);
    expect(ids({ dauer: "jahr" })).toEqual(["m4"]);
    expect(ids({ dauer: "semester" })).toEqual(["m1", "m2", "m3"]);
  });

  it("Freitext durchsucht Titel, Partner, Ort und Lehrperson, ohne Groß/Klein und ß", () => {
    expect(ids({ q: "fussball" })).toEqual(["m4"]);
    expect(ids({ q: "rotes kreuz" })).toEqual(["m3"]);
    expect(ids({ q: "winkler" })).toEqual(["m2"]);
    expect(ids({ q: "r105" })).toEqual(["m1"]);
    expect(ids({ q: "nachhilfe englisch" })).toEqual(["m2"]);
  });

  it("verknüpft mehrere Filter mit UND", () => {
    expect(ids({ kategorie: "NACHHILFE", lehrkraft: "t1" })).toEqual(["m1"]);
    expect(ids({ kategorie: "SPORT", datum: "2026-10-05" })).toEqual([]);
  });

  it("normalisiert Umlaute", () => {
    expect(normalize("Übung Größe")).toBe("ubung grosse");
  });
});
