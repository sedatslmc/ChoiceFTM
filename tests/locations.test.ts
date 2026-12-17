import { describe, expect, it } from "vitest";
import { compareRooms, formatLocation, parseLocation } from "@/lib/locations";

describe("Ort eines Moduls", () => {
  it("speichert HTL-Räume natürlich sortiert", () => {
    expect(formatLocation({ place: "HTL", rooms: ["116a", "AULA", "17", "102"], other: "" })).toBe("HTL Dornbirn – 17, 102, 116a, AULA");
  });
  it("WIFI ohne Raum genügt", () => {
    expect(formatLocation({ place: "WIFI", rooms: [], other: "" })).toBe("WIFI");
    expect(parseLocation("WIFI")).toEqual({ place: "WIFI", rooms: [], other: "" });
  });
  it("liest gespeicherte Orte zurück", () => {
    expect(parseLocation("HTL Dornbirn – 102, 116a")).toEqual({ place: "HTL", rooms: ["102", "116a"], other: "" });
    expect(parseLocation("WIFI – ba1")).toEqual({ place: "WIFI", rooms: ["ba1"], other: "" });
    expect(parseLocation("Kletterhalle Dornbirn")).toEqual({ place: "OTHER", rooms: [], other: "Kletterhalle Dornbirn" });
  });
  it("neues Modul startet bei HTL Dornbirn", () => {
    expect(parseLocation("")).toEqual({ place: "HTL", rooms: [], other: "" });
  });
  it("sortiert Nummern vor Namen", () => {
    expect(["TS1", "7", "106a", "18", "AULA", "106"].sort(compareRooms)).toEqual(["7", "18", "106", "106a", "AULA", "TS1"]);
  });
});
