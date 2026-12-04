import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signLogin, verifyLogin } from "@/lib/auth/cookie";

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

describe("Login-Cookie", () => {
  it("ist gültig mit dem richtigen Schlüssel und vor Ablauf", async () => {
    const value = await signLogin("user-1", Date.now() + 60_000, "key-a");
    expect(await verifyLogin(value, "key-a")).toBe(true);
  });
  it("wird mit neuem Schlüssel (abgemeldet) oder nach Ablauf ungültig", async () => {
    const value = await signLogin("user-1", Date.now() + 60_000, "key-a");
    expect(await verifyLogin(value, "key-b")).toBe(false);
    expect(await verifyLogin(value, "key-a", Date.now() + 120_000)).toBe(false);
  });
  it("lässt sich nicht auf einen anderen Benutzer umschreiben", async () => {
    const value = await signLogin("user-1", Date.now() + 60_000, "key-a");
    expect(await verifyLogin(value.replace("user-1", "user-2"), "key-a")).toBe(false);
    expect(await verifyLogin("kaputt", "key-a")).toBe(false);
  });
});
