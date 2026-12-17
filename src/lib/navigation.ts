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
    { label: "Stundenplan", href: "/stundenplan" },
    { label: "Personen", href: "/benutzer" },
  ],
  // Auch Lehrpersonen haben immer sichtbare Reiter, damit der Weg zurück zur Startseite klar ist.
  TEACHER: [
    { label: "Übersicht", href: "/dashboard" },
    { label: "Meine Module", href: "/module", short: "Module" },
    { label: "Stundenplan", href: "/stundenplan" },
  ],
  STUDENT: [
    { label: "Übersicht", href: "/dashboard" },
    { label: "Module wählen", href: "/module" },
    { label: "Stundenplan", href: "/stundenplan" },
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
  if (pathname.startsWith("/module") || pathname.startsWith("/kategorien") || pathname.startsWith("/raeume")) return items.find((i) => i.href === "/module")?.href ?? items[0]?.href;
  if (pathname.startsWith("/schuljahre")) return "/dashboard";
  return undefined;
}

export type BackLink = { href: string; label: string };

/**
 * Zurück-Link oberhalb jeder Unterseite (alles, was kein Reiter ist), z. B. von einem Modul
 * zurück zu „Meine Module“ oder von einem Termin zurück zum Modul. So muss niemand wissen,
 * dass das Logo zur Startseite führt.
 */
export function backLinkFor(role: Role, pathname: string, classHead = false): BackLink | null {
  const items = navigationFor(role, classHead);
  if (items.some((i) => i.href === pathname)) return null; // Reiter selbst: kein Zurück nötig
  const tab = (href: string, fallback: string): BackLink => ({ href, label: items.find((i) => i.href === href)?.label ?? fallback });
  const parts = pathname.split("/").filter(Boolean);
  const [first, second, third] = parts;
  switch (first) {
    case "module":
      if (second && second !== "neu" && third) return { href: `/module/${second}`, label: "Zum Modul" };
      return tab("/module", "Module");
    case "benutzer":
      return tab("/benutzer", "Personen");
    case "schuljahre":
      return second ? { href: "/schuljahre", label: "Schuljahre" } : tab("/dashboard", "Übersicht");
    case "kategorien":
    case "raeume":
      return tab("/module", "Module");
    case "klasse":
      return null; // eigene Zurück-Links mit der gewählten Klasse
    default:
      return tab("/dashboard", "Übersicht");
  }
}
