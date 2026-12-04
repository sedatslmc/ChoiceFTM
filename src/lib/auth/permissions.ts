import type { Role } from "@/db/schema";

/**
 * Rollen und Rechte (bewusst einfach):
 *
 *   ADMIN    alles: Schuljahre, Benutzer, alle Module, Anmeldungen jederzeit, Exporte
 *   TEACHER  eigene Module, deren Termine, Teilnehmerlisten und Anwesenheit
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
export function canManageModule(actor: Actor, module: { teacherId: string }): boolean {
  return actor.role === "ADMIN" || (actor.role === "TEACHER" && module.teacherId === actor.id);
}
