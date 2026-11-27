import type { Role } from "@/db/schema";

export type NavIcon = "dashboard" | "modules" | "mine" | "users" | "calendar" | "reports" | "profile";
export type NavItem = { label: string; href: string; icon: NavIcon };

/** Rollenbasierte Navigation: jede Rolle sieht nur, was sie auch darf. */
export const NAVIGATION: Record<Role, NavItem[]> = {
  ADMIN: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Module", href: "/module", icon: "modules" },
    { label: "Benutzer", href: "/benutzer", icon: "users" },
    { label: "Schuljahre", href: "/schuljahre", icon: "calendar" },
    { label: "Auswertungen", href: "/auswertungen", icon: "reports" },
  ],
  TEACHER: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Meine Module", href: "/module", icon: "modules" },
  ],
  STUDENT: [
    { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
    { label: "Modulangebot", href: "/module", icon: "modules" },
    { label: "Meine Module", href: "/meine-module", icon: "mine" },
  ],
};

export const ACCOUNT_NAVIGATION: NavItem[] = [{ label: "Mein Profil", href: "/profil", icon: "profile" }];
