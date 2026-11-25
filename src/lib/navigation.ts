import type { Role } from "@prisma/client";

/**
 * Rollenbasierte Navigation (Kapitel 12 der Spezifikation).
 * `phase` kennzeichnet Bereiche, die erst in einer späteren Phase umgesetzt
 * werden; sie erscheinen ausgegraut mit Hinweis. Ist ein Bereich fertig,
 * wird `phase` entfernt.
 */
export type NavIcon =
  | "dashboard" | "calendar" | "modules" | "students" | "teachers" | "enrollments"
  | "attendance" | "reports" | "certificates" | "settings" | "discover" | "hours" | "profile" | "users";

export type NavItem = { label: string; href: string; icon: NavIcon; phase?: number };

export const NAVIGATION: Record<Role, NavItem[]> = {
  ADMIN: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Benutzer", href: "/admin/benutzer", icon: "users" },
    { label: "Schuljahre", href: "/admin/schuljahre", icon: "calendar", phase: 2 },
    { label: "Module", href: "/admin/module", icon: "modules", phase: 2 },
    { label: "Anmeldungen & Zuteilung", href: "/admin/anmeldungen", icon: "enrollments", phase: 3 },
    { label: "Anwesenheit & Stunden", href: "/admin/stunden", icon: "attendance", phase: 4 },
    { label: "Auswertungen", href: "/admin/auswertungen", icon: "reports", phase: 5 },
    { label: "Zertifikate", href: "/admin/zertifikate", icon: "certificates", phase: 5 },
    { label: "Einstellungen", href: "/admin/einstellungen", icon: "settings", phase: 2 },
  ],
  TEACHER: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Meine Module", href: "/lehrperson/module", icon: "modules", phase: 2 },
    { label: "Termine", href: "/lehrperson/termine", icon: "calendar", phase: 2 },
    { label: "Teilnehmer", href: "/lehrperson/teilnehmer", icon: "students", phase: 3 },
    { label: "Anwesenheit", href: "/lehrperson/anwesenheit", icon: "attendance", phase: 4 },
    { label: "Auswertungen", href: "/lehrperson/auswertungen", icon: "reports", phase: 5 },
  ],
  STUDENT: [
    { label: "Mein Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Module entdecken", href: "/schueler/module", icon: "discover", phase: 3 },
    { label: "Meine Anmeldungen", href: "/schueler/anmeldungen", icon: "enrollments", phase: 3 },
    { label: "Meine Stunden", href: "/schueler/stunden", icon: "hours", phase: 4 },
    { label: "Teilnahme & Zertifikate", href: "/schueler/zertifikate", icon: "certificates", phase: 5 },
  ],
};

/** Gemeinsame Einträge für alle Rollen (unten in der Seitenleiste). */
export const ACCOUNT_NAVIGATION: NavItem[] = [{ label: "Mein Profil", href: "/profil", icon: "profile" }];
