import type { Role } from "@prisma/client";

/**
 * Zentrale Rechteverwaltung.
 *
 * Jede Berechtigung wird serverseitig geprüft (Server Components, Server Actions,
 * Route Handler). Die Navigation nutzt dieselbe Tabelle, damit Rollen nur sehen,
 * was sie auch dürfen.
 *
 * Objektbezogene Regeln (z. B. "Lehrperson darf nur eigene Module bearbeiten",
 * "Schüler sieht nur eigene Daten") liegen in den `can*`-Funktionen unten.
 */
export const PERMISSIONS = {
  // Benutzerverwaltung
  "users.read": ["ADMIN"],
  "users.manage": ["ADMIN"],
  // Schuljahre & Einstellungen
  "schoolYears.manage": ["ADMIN"],
  "settings.manage": ["ADMIN"],
  // Module
  "modules.readAll": ["ADMIN"],
  "modules.manageAll": ["ADMIN"],
  "modules.createOwn": ["ADMIN", "TEACHER"],
  "modules.browse": ["STUDENT"],
  // Anmeldung & Zuteilung
  "enrollments.manage": ["ADMIN"],
  "enrollments.self": ["STUDENT"],
  // Anwesenheit & Stunden
  "attendance.recordOwn": ["ADMIN", "TEACHER"],
  "hours.adjust": ["ADMIN"],
  "hours.readOwn": ["STUDENT"],
  // Auswertungen & Zertifikate
  "reports.schoolWide": ["ADMIN"],
  "reports.ownModules": ["ADMIN", "TEACHER"],
  "certificates.manage": ["ADMIN"],
  "certificates.readOwn": ["STUDENT"],
  // Protokoll
  "audit.read": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

type Actor = { id: string; role: Role };

/** Darf `actor` die Daten des Schülers `studentId` sehen? */
export function canViewStudentData(actor: Actor, studentId: string): boolean {
  if (actor.role === "ADMIN") return true;
  if (actor.role === "STUDENT") return actor.id === studentId;
  // Lehrpersonen sehen Schüler nur über ihre Module (Prüfung in der Modul-Logik).
  return false;
}

/** Darf `actor` ein Modul mit den angegebenen Betreuern verwalten? */
export function canManageModule(actor: Actor, supervisorIds: readonly string[]): boolean {
  if (actor.role === "ADMIN") return true;
  if (actor.role === "TEACHER") return supervisorIds.includes(actor.id);
  return false;
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  TEACHER: "Lehrperson / Betreuer",
  STUDENT: "Schüler/in",
};
