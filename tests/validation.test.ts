import { describe, expect, it } from "vitest";
import { passwordSchema } from "@/lib/validation/common";
import { userFormSchema } from "@/lib/validation/users";
import { formatHours, minutesToHours, progressPercent } from "@/lib/utils";

describe("Validierung", () => {
  it("Passwortregeln", () => {
    expect(passwordSchema.safeParse("kurz1").success).toBe(false);
    expect(passwordSchema.safeParse("nurbuchstaben").success).toBe(false);
    expect(passwordSchema.safeParse("1234567890").success).toBe(false);
    expect(passwordSchema.safeParse("Wahlmodul2026").success).toBe(true);
  });

  it("Schüler benötigen eine Klasse", () => {
    const base = { firstName: "Lena", lastName: "Huber", email: "LENA@Schule.at ", role: "STUDENT" };
    expect(userFormSchema.safeParse(base).success).toBe(false);
    const ok = userFormSchema.safeParse({ ...base, className: "4b" });
    expect(ok.success).toBe(true);
    expect(ok.data?.email).toBe("lena@schule.at");
  });

  it("leeres Passwort wird als 'kein Passwort' behandelt", () => {
    const r = userFormSchema.safeParse({ firstName: "A", lastName: "B", email: "a@b.at", role: "ADMIN", password: "" });
    expect(r.success).toBe(true);
    expect(r.data?.password).toBeUndefined();
  });
});

describe("Stundenhilfen", () => {
  it("rechnet Minuten in Stunden um", () => {
    expect(minutesToHours(90)).toBe(1.5);
    expect(minutesToHours(175 * 60)).toBe(175);
    expect(formatHours(45)).toBe("0,75 h");
  });

  it("Fortschritt aus dem Beispiel der Spezifikation (112 von 175 h = 64 %)", () => {
    expect(progressPercent(112, 175)).toBe(64);
    expect(progressPercent(200, 175)).toBe(100);
    expect(progressPercent(0, 0)).toBe(100);
  });
});
