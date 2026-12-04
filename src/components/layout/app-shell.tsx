"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Radio, UserCircle } from "lucide-react";
import type { Role } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { activeHref, NAVIGATION } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/auth-actions";
import { Avatar } from "@/components/ui/avatar";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

type ShellUser = { firstName: string; lastName: string; email: string; role: Role };

/** Konto-Menü oben rechts: Profil und Abmelden. */
function AccountMenu({ user }: { user: ShellUser }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-muted [&::-webkit-details-marker]:hidden">
        <Avatar user={user} className="size-8" />
        <span className="hidden text-sm font-medium sm:block">{user.firstName}</span>
        <ChevronDown className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
        <span className="sr-only">Konto-Menü</span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border bg-surface p-1.5 shadow-elevated animate-fade-in">
        <div className="px-3 py-2">
          <p className="truncate text-sm font-medium">
            {user.firstName} {user.lastName}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {ROLE_LABELS[user.role]} · {user.email}
          </p>
        </div>
        <Link href="/profil" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-muted">
          <UserCircle className="size-4" /> Mein Profil
        </Link>
        <form action={logoutAction}>
          <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
            <LogOut className="size-4" /> Abmelden
          </button>
        </form>
      </div>
    </details>
  );
}

function Tabs({ role, className }: { role: Role; className?: string }) {
  const items = NAVIGATION[role];
  const pathname = usePathname();
  const active = activeHref(items, pathname);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Hauptnavigation" className={className}>
      <ul className="flex gap-1">
        {items.map((item) => (
          <li key={item.href} className="flex-1 sm:flex-none">
            <Link
              href={item.href}
              aria-current={active === item.href ? "page" : undefined}
              className={cn(
                "block rounded-lg px-3.5 py-2 text-center text-sm font-medium transition-colors",
                active === item.href ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** App-Rahmen: eine schlanke Kopfzeile mit wenigen Reitern statt einer Seitenleiste. */
export function AppShell({ user, live, children }: { user: ShellUser; live?: { title: string }; children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link href="/dashboard" aria-label="Zur Übersicht">
            <Logo />
          </Link>
          <Tabs role={user.role} className="ml-4 hidden sm:block" />
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <AccountMenu user={user} />
          </div>
        </div>
        <Tabs role={user.role} className="border-t px-4 py-2 sm:hidden" />
        {live && pathname !== "/dashboard" && (
          <Link href="/dashboard" className="flex items-center justify-center gap-2 bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            <Radio className="size-4 animate-pulse" /> {live.title} läuft gerade · Anwesenheit kontrollieren
          </Link>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
