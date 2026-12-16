import { describe, expect, it } from "vitest";
import { canManageStudent } from "@/lib/auth/permissions";
import { navigationFor } from "@/lib/navigation";

const student = (className: string | null) => ({ role: "STUDENT" as const, className });

describe("Klassenvorstand", () => {
  it("darf nur Schüler der eigenen Klasse(n) verwalten", () => {
    const kv = { id: "t", role: "TEACHER" as const };
    expect(canManageStudent(kv, student("3a"), ["3a", "4b"])).toBe(true);
    expect(canManageStudent(kv, student("4b"), ["3a", "4b"])).toBe(true);
    expect(canManageStudent(kv, student("3b"), ["3a"])).toBe(false);
    expect(canManageStudent(kv, student(null), ["3a"])).toBe(false);
    expect(canManageStudent(kv, { role: "TEACHER", className: "3a" }, ["3a"])).toBe(false);
  });
  it("Lehrperson ohne Klasse darf keine Schüler verwalten, Administration alle", () => {
    expect(canManageStudent({ id: "t", role: "TEACHER" }, student("3a"), [])).toBe(false);
    expect(canManageStudent({ id: "a", role: "ADMIN" }, student("3a"), [])).toBe(true);
    expect(canManageStudent({ id: "s", role: "STUDENT" }, student("3a"), ["3a"])).toBe(false);
  });
  it("bekommt den Reiter „Meine Klasse“", () => {
    expect(navigationFor("TEACHER").map((i) => i.href)).toEqual(["/dashboard"]);
    expect(navigationFor("TEACHER", true).map((i) => i.href)).toEqual(["/dashboard", "/klasse"]);
    expect(navigationFor("STUDENT", true).map((i) => i.href)).not.toContain("/klasse");
  });
});
