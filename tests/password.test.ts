import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";

describe("Passwort-Hashing (Argon2id)", () => {
  it("erzeugt Argon2id-Hashes und prüft sie korrekt", async () => {
    const h = await hashPassword("Sicheres-Passwort1");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(h, "Sicheres-Passwort1")).toBe(true);
    expect(await verifyPassword(h, "falsch")).toBe(false);
  });

  it("liefert false statt eines Fehlers bei ungültigem Hash", async () => {
    expect(await verifyPassword("kein-hash", "egal")).toBe(false);
  });
});

describe("Tokens", () => {
  it("sind zufällig, URL-sicher und werden deterministisch gehasht", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).toHaveLength(64);
  });
});
