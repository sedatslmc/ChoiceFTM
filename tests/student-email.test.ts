import { describe, expect, it } from "vitest";
import { isStudentEmail, namesFromStudentEmail } from "@/lib/student-email";

describe("Schul-E-Mail für die Selbstregistrierung", () => {
  it("akzeptiert nur vorname.nachname@student.htldornbirn.at", () => {
    expect(isStudentEmail("max.mustermann@student.htldornbirn.at")).toBe(true);
    expect(isStudentEmail("Max.Mustermann@Student.HTLDornbirn.at")).toBe(true);
    expect(isStudentEmail("max@student.htldornbirn.at")).toBe(false);
    expect(isStudentEmail("max.mustermann@htldornbirn.at")).toBe(false);
    expect(isStudentEmail("max.mustermann@student.htldornbirn.at.evil.com")).toBe(false);
    expect(isStudentEmail("max.mustermann@gmail.com")).toBe(false);
  });
  it("liest Vor- und Nachname aus der Adresse", () => {
    expect(namesFromStudentEmail("anna-lena.muster-frau@student.htldornbirn.at")).toEqual({ firstName: "Anna-Lena", lastName: "Muster-Frau" });
    expect(namesFromStudentEmail("max.van.berg@student.htldornbirn.at")).toEqual({ firstName: "Max", lastName: "Van Berg" });
    expect(namesFromStudentEmail("x@y.at")).toBeNull();
  });
});
