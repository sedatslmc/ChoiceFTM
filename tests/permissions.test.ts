import { describe, expect, it } from "vitest";
import { canManageStudent } from "@/lib/auth/permissions";
import { backLinkFor, navigationFor } from "@/lib/navigation";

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
    expect(navigationFor("TEACHER").map((i) => i.href)).toEqual(["/dashboard", "/module", "/stundenplan"]);
    expect(navigationFor("TEACHER", true).map((i) => i.href)).toEqual(["/dashboard", "/module", "/stundenplan", "/klasse"]);
    expect(navigationFor("STUDENT", true).map((i) => i.href)).not.toContain("/klasse");
  });
});

describe("Zurück-Link", () => {
  it("fehlt auf Reitern und führt sonst eine Ebene nach oben", () => {
    expect(backLinkFor("TEACHER", "/dashboard")).toBeNull();
    expect(backLinkFor("TEACHER", "/module")).toBeNull();
    expect(backLinkFor("TEACHER", "/module/abc")).toEqual({ href: "/module", label: "Meine Module" });
    expect(backLinkFor("STUDENT", "/module/abc")).toEqual({ href: "/module", label: "Module wählen" });
    expect(backLinkFor("TEACHER", "/module/abc/termin/t1")).toEqual({ href: "/module/abc", label: "Zum Modul" });
    expect(backLinkFor("TEACHER", "/module/abc/bearbeiten")).toEqual({ href: "/module/abc", label: "Zum Modul" });
    expect(backLinkFor("TEACHER", "/module/neu")).toEqual({ href: "/module", label: "Meine Module" });
    expect(backLinkFor("STUDENT", "/profil")).toEqual({ href: "/dashboard", label: "Übersicht" });
    expect(backLinkFor("ADMIN", "/benutzer/x")).toEqual({ href: "/benutzer", label: "Personen" });
    expect(backLinkFor("ADMIN", "/schuljahre/y")).toEqual({ href: "/schuljahre", label: "Schuljahre" });
  });
});
