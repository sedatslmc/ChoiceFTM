import type { Role } from "@/db/schema";

/**
 * Rollen und Rechte (bewusst einfach):
 *
 *   ADMIN    alles: Schuljahre, Klassenvorstände, Benutzer, Kategorien, alle Module, Anmeldungen
 *            jederzeit (auch direkt auf der Seite eines Schülers), Anwesenheit, Exporte
 *   TEACHER  eigene Module (auch als 2. Lehrperson): Termine, Anmeldezeitraum, Teilnehmer eintragen, Anwesenheit
 *            als Klassenvorstand zusätzlich für die eigene Klasse: Stunden und Module aller Schüler sehen,
 *            sie jederzeit in Module ein- und austragen, Passwort zurücksetzen, Klassen-Export
 *   STUDENT  Modulkatalog, eigene An-/Abmeldung im Anmeldezeitraum, eigene Stunden und Zertifikate
 *
 * Jede Seite, Server Action und API-Route prüft die Rolle serverseitig
 * (requireUser / assertUser in session.ts). Objektbezogene Regeln stehen hier.
 */
export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  TEACHER: "Lehrperson",
  STUDENT: "Schüler/in",
};

type Actor = { id: string; role: Role };

/** Darf `actor` das Modul (Termine, Teilnehmer, Anwesenheit) verwalten? */
export function canManageModule(actor: Actor, module: { teacherId: string; coTeacherIds?: readonly string[] }): boolean {
  return actor.role === "ADMIN" || (actor.role === "TEACHER" && (module.teacherId === actor.id || Boolean(module.coTeacherIds?.includes(actor.id))));
}

/**
 * Darf `actor` die Daten dieses Schülers sehen und ihn verwalten (Klassenvorstand)?
 * `headed` = Klassen, die `actor` als Klassenvorstand führt.
 */
export function canManageStudent(
  actor: Actor,
  student: { role: Role; className: string | null },
  headed: readonly string[],
): boolean {
  if (student.role !== "STUDENT") return false;
  if (actor.role === "ADMIN") return true;
  return actor.role === "TEACHER" && student.className !== null && headed.includes(student.className);
}
