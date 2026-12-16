"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { Role } from "@/db/schema";
import { backLinkFor } from "@/lib/navigation";

/** Rolle der angemeldeten Person für Navigationshilfen innerhalb der Seiten. */
export const NavContext = createContext<{ role: Role; classHead: boolean } | null>(null);

/**
 * „← Meine Module“ usw. über dem Seiteninhalt. Steht im Template (also im Seiteninhalt),
 * damit Next.js beim Seitenwechsel nicht unter die schwebende Kopfzeile scrollt und ihn verdeckt.
 */
export function BackLink() {
  const nav = useContext(NavContext);
  const pathname = usePathname();
  const back = nav ? backLinkFor(nav.role, pathname, nav.classHead) : null;
  if (!back) return null;
  return (
    <Link
      href={back.href}
      className="-ml-2 mb-3 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> {back.label}
    </Link>
  );
}
