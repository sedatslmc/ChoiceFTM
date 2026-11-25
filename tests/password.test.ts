import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";

describe("Passwort-Hashing (PBKDF2-SHA256)", () => {
  it("erzeugt gesalzene Hashes und prüft sie korrekt", async () => {
    const h = await hashPassword("Sicheres-Passwort1");
    expect(h.startsWith("pbkdf2_sha256$100000$")).toBe(true);
    expect(await hashPassword("Sicheres-Passwort1")).not.toBe(h);
    expect(await verifyPassword(h, "Sicheres-Passwort1")).toBe(true);
    expect(await verifyPassword(h, "falsch")).toBe(false);
  });

  it("liefert false statt eines Fehlers bei ungültigem Hash", async () => {
    expect(await verifyPassword("kein-hash", "egal")).toBe(false);
    expect(await verifyPassword("pbkdf2_sha256$999999999$AAAA$AAAA", "egal")).toBe(false);
  });

  it("bleibt mit gespeicherter Iterationszahl gültig", async () => {
    const h = await hashPassword("Altes-Passwort1", 1000);
    expect(await verifyPassword(h, "Altes-Passwort1")).toBe(true);
  });
});

describe("Tokens", () => {
  it("sind zufällig, URL-sicher und werden deterministisch gehasht", async () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await hashToken(a)).toBe(await hashToken(a));
    expect(await hashToken(a)).toHaveLength(64);
  });
});
