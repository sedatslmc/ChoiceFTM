import { describe, expect, it } from "vitest";
import { CODE_MAX_ATTEMPTS, checkCode, generateCode, hashCode } from "../src/lib/auth/codes";
import { formatHours } from "../src/lib/utils";

describe("E-Mail-Codes", () => {
  it("erzeugt sechsstellige Codes", () => {
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });

  it("prüft Code, Zweck, Ablauf und Fehlversuche", async () => {
    const now = 1_000_000;
    const state = { codeHash: await hashCode("u1", "123456"), codePurpose: "VERIFY", codeExpires: now + 1000, codeAttempts: 0 };
    expect(await checkCode("u1", state, "VERIFY", "123 456", now)).toBe("ok");
    expect(await checkCode("u1", state, "VERIFY", "654321", now)).toBe("wrong");
    expect(await checkCode("u2", state, "VERIFY", "123456", now)).toBe("wrong");
    expect(await checkCode("u1", state, "RESET", "123456", now)).toBe("none");
    expect(await checkCode("u1", state, "VERIFY", "123456", now + 2000)).toBe("expired");
    expect(await checkCode("u1", { ...state, codeAttempts: CODE_MAX_ATTEMPTS }, "VERIFY", "123456", now)).toBe("locked");
    expect(await checkCode("u1", { ...state, codeHash: null }, "VERIFY", "123456", now)).toBe("none");
  });
});

describe("Stundenanzeige", () => {
  it("zeigt immer ganze Stunden", () => {
    expect(formatHours(0)).toBe("0 h");
    expect(formatHours(90)).toBe("2 h");
    expect(formatHours(7070)).toBe("118 h");
    expect(formatHours(25 * 60)).toBe("25 h");
  });
});
