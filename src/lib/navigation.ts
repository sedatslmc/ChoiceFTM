import type { Role } from "@/db/schema";

export type NavItem = { label: string; href: string };

/**
 * Bewusst wenige Reiter: jede Rolle sieht nur das Nötigste.
 * Alles Weitere (Schuljahr, Exporte, Zertifikate) liegt auf der Übersicht.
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
  ],
};

/** Aktiver Reiter: längster passender Pfad (Modul-Detailseiten gehören zu "Module"). */
export function activeHref(items: NavItem[], pathname: string): string | undefined {
  const match = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const hit = items.filter((i) => match(i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  if (hit) return hit.href;
  // Unterseiten ohne eigenen Reiter (Schuljahre, Modul einer Lehrperson) zählen zur Übersicht bzw. zu Module.
  if (pathname.startsWith("/module")) return items.find((i) => i.href === "/module")?.href ?? items[0]?.href;
  if (pathname.startsWith("/schuljahre")) return "/dashboard";
  return undefined;
}
