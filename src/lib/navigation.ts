import type { Role } from "@/db/schema";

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
    { label: "Schuljahre", href: "/admin/schuljahre", icon: "calendar" },
    { label: "Module", href: "/module", icon: "modules" },
    { label: "Termine", href: "/termine", icon: "calendar" },
    { label: "Anmeldungen & Zuteilung", href: "/admin/anmeldungen", icon: "enrollments" },
    { label: "Anwesenheit & Stunden", href: "/admin/stunden", icon: "attendance", phase: 4 },
    { label: "Auswertungen", href: "/admin/auswertungen", icon: "reports", phase: 5 },
    { label: "Zertifikate", href: "/admin/zertifikate", icon: "certificates", phase: 5 },
    { label: "Einstellungen", href: "/admin/einstellungen", icon: "settings" },
  ],
  TEACHER: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Meine Module", href: "/module", icon: "modules" },
    { label: "Termine", href: "/termine", icon: "calendar" },
    { label: "Teilnehmer", href: "/teilnehmer", icon: "students" },
    { label: "Anwesenheit", href: "/lehrperson/anwesenheit", icon: "attendance", phase: 4 },
    { label: "Auswertungen", href: "/lehrperson/auswertungen", icon: "reports", phase: 5 },
  ],
  STUDENT: [
    { label: "Mein Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Module entdecken", href: "/schueler/module", icon: "discover" },
    { label: "Meine Anmeldungen", href: "/schueler/anmeldungen", icon: "enrollments" },
    { label: "Meine Stunden", href: "/schueler/stunden", icon: "hours", phase: 4 },
    { label: "Teilnahme & Zertifikate", href: "/schueler/zertifikate", icon: "certificates", phase: 5 },
  ],
};

/** Gemeinsame Einträge für alle Rollen (unten in der Seitenleiste). */
export const ACCOUNT_NAVIGATION: NavItem[] = [{ label: "Mein Profil", href: "/profil", icon: "profile" }];
