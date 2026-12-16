import type { Role } from "@/db/schema";

/** `short`: kürzere Beschriftung für die Leiste unten auf dem Handy */
export type NavItem = { label: string; href: string; short?: string };

/**
 * Bewusst wenige Reiter: jede Rolle sieht nur das Nötigste.
 * Alles Weitere (Schuljahr, Exporte) liegt auf der Übersicht; Schüler haben einen eigenen Reiter für Nachweise.
 */
export const NAVIGATION: Record<Role, NavItem[]> = {
  ADMIN: [
    { label: "Übersicht", href: "/dashboard" },
    { label: "Module", href: "/module" },
    { label: "Personen", href: "/benutzer" },
  ],
  TEACHER: [{ label: "Meine Module", href: "/dashboard" }],
  STUDENT: [
    { label: "Übersicht", href: "/dashboard" },
    { label: "Module wählen", href: "/module" },
    { label: "Zertifikate & Kurzbestätigung", href: "/zertifikate", short: "Zertifikate" },
  ],
};

/** Reiter einer Person: Klassenvorstände bekommen zusätzlich „Meine Klasse“. */
export function navigationFor(role: Role, classHead = false): NavItem[] {
  if (role === "TEACHER" && classHead) return [...NAVIGATION.TEACHER, { label: "Meine Klasse", href: "/klasse", short: "Klasse" }];
  return NAVIGATION[role];
}

/** Aktiver Reiter: längster passender Pfad (Modul-Detailseiten gehören zu "Module"). */
export function activeHref(items: NavItem[], pathname: string): string | undefined {
  const match = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const hit = items.filter((i) => match(i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  if (hit) return hit.href;
  // Unterseiten ohne eigenen Reiter (Schuljahre, Modul einer Lehrperson) zählen zur Übersicht bzw. zu Module.
  if (pathname.startsWith("/module") || pathname.startsWith("/kategorien")) return items.find((i) => i.href === "/module")?.href ?? items[0]?.href;
  if (pathname.startsWith("/schuljahre")) return "/dashboard";
  return undefined;
}
