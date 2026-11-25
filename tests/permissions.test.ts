import { describe, expect, it } from "vitest";
import { PERMISSIONS, canManageModule, canViewStudentData, hasPermission } from "@/lib/auth/permissions";

describe("Rollen und Berechtigungen", () => {
  it("nur Administratoren verwalten Benutzer", () => {
    expect(hasPermission("ADMIN", "users.manage")).toBe(true);
    expect(hasPermission("TEACHER", "users.manage")).toBe(false);
    expect(hasPermission("STUDENT", "users.manage")).toBe(false);
  });

  it("Lehrpersonen dürfen eigene Module anlegen und Anwesenheit erfassen", () => {
    expect(hasPermission("TEACHER", "modules.createOwn")).toBe(true);
    expect(hasPermission("TEACHER", "attendance.recordOwn")).toBe(true);
    expect(hasPermission("TEACHER", "modules.manageAll")).toBe(false);
  });

  it("Schüler haben keine Verwaltungsrechte", () => {
    const studentPermissions = Object.entries(PERMISSIONS)
      .filter(([, roles]) => (roles as readonly string[]).includes("STUDENT"))
      .map(([p]) => p);
    expect(studentPermissions.every((p) => /(\.self|\.readOwn|\.browse)$/.test(p))).toBe(true);
  });

  it("Schüler sehen ausschließlich ihre eigenen Daten", () => {
    expect(canViewStudentData({ id: "s1", role: "STUDENT" }, "s1")).toBe(true);
    expect(canViewStudentData({ id: "s1", role: "STUDENT" }, "s2")).toBe(false);
    expect(canViewStudentData({ id: "a1", role: "ADMIN" }, "s2")).toBe(true);
  });

  it("Lehrpersonen verwalten nur Module, die sie betreuen", () => {
    expect(canManageModule({ id: "t1", role: "TEACHER" }, ["t1", "t2"])).toBe(true);
    expect(canManageModule({ id: "t3", role: "TEACHER" }, ["t1", "t2"])).toBe(false);
    expect(canManageModule({ id: "a1", role: "ADMIN" }, [])).toBe(true);
    expect(canManageModule({ id: "s1", role: "STUDENT" }, ["s1"])).toBe(false);
  });
});
