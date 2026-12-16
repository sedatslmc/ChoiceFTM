"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Award, ChevronDown, FlaskConical, GraduationCap, House, LayoutGrid, LogOut, Radio, UserCircle, Users, type LucideIcon } from "lucide-react";
import type { Role } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { activeHref, backLinkFor, navigationFor } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/auth-actions";
import { Avatar } from "@/components/ui/avatar";
import { Toaster } from "@/components/app/toast";
import { Logo } from "./logo";
import { SiteFooter } from "./site-footer";
import { ThemeToggle } from "./theme-toggle";
import { HelpButton, Tutorial } from "./tutorial";

type ShellUser = { firstName: string; lastName: string; email: string; role: Role };

/** Konto-Menü oben rechts: Profil und Abmelden. */
function AccountMenu({ user, guest, headOf }: { user: ShellUser; guest: boolean; headOf: string[] }) {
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
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full p-1 pr-1.5 hover:bg-foreground/[0.06] [&::-webkit-details-marker]:hidden">
        <Avatar user={user} className="size-8" />
        <span className="hidden text-sm font-medium sm:block">{user.firstName}</span>
        <ChevronDown className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
        <span className="sr-only">Konto-Menü</span>
      </summary>
      <div className="glass-thick absolute right-0 z-40 mt-2 w-64 rounded-[18px] p-1.5 animate-fade-in">
        <div className="px-3 py-2">
          <p className="truncate text-sm font-medium">
            {user.firstName} {user.lastName}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {headOf.length ? `Klassenvorstand ${headOf.join(", ")}` : ROLE_LABELS[user.role]} · {user.email}
          </p>
        </div>
        <Link href="/profil" className="flex items-center gap-2 rounded-[12px] px-3 py-2 text-sm hover:bg-foreground/[0.06]">
          <UserCircle className="size-4" /> Mein Profil
        </Link>
        <form action={logoutAction}>
          <button type="submit" className="flex w-full items-center gap-2 rounded-[12px] px-3 py-2 text-left text-sm hover:bg-foreground/[0.06]">
            <LogOut className="size-4" /> {guest ? "Gastzugang beenden" : "Abmelden"}
          </button>
        </form>
      </div>
    </details>
  );
}

const ICONS: Record<string, LucideIcon> = { "/dashboard": House, "/module": LayoutGrid, "/benutzer": Users, "/zertifikate": Award, "/klasse": GraduationCap };

/** Markiert den angeklickten Reiter sofort, nicht erst wenn die neue Seite geladen ist. */
function useOptimisticActive(role: Role, classHead: boolean) {
  const items = navigationFor(role, classHead);
  const pathname = usePathname();
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [pathname]);
  return { items, active: pending ?? activeHref(items, pathname), select: setPending };
}

/** Desktop: Reiter als Segment-Pille in der Kopfzeile. */
function Tabs({ role, classHead, className }: { role: Role; classHead: boolean; className?: string }) {
  const { items, active, select } = useOptimisticActive(role, classHead);
  if (items.length < 2) return null;
  return (
    <nav aria-label="Hauptnavigation" className={className}>
      <ul className="flex gap-0.5 rounded-full bg-foreground/[0.06] p-1">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={() => select(item.href)}
              aria-current={active === item.href ? "page" : undefined}
              className={cn(
                "block rounded-full px-4 py-1.5 text-center text-[0.8125rem] font-medium transition-colors duration-150",
                active === item.href
                  ? "bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/[0.14]"
                  : "text-muted-foreground hover:text-foreground",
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

/** Mobil: schwebende Glas-Leiste unten mit Symbolen (wie SDT OS). */
function BottomBar({ role, classHead }: { role: Role; classHead: boolean }) {
  const { items, active, select } = useOptimisticActive(role, classHead);
  if (items.length < 2) return null;
  return (
    <nav
      aria-label="Hauptnavigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),12px)] sm:hidden"
    >
      <ul className="glass-chrome bottom-bar pointer-events-auto flex w-full max-w-[420px] items-center gap-1 rounded-full p-1.5 shadow-float">
        {items.map((item) => {
          const Icon = ICONS[item.href] ?? House;
          const on = active === item.href;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                onClick={() => select(item.href)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-full py-1.5 text-[0.6875rem] font-semibold transition-colors",
                  on ? "bg-foreground/[0.08] text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                {item.short ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** App-Rahmen: schlanke Glas-Kopfzeile, Reiter oben (Desktop) bzw. unten (Handy). */
export function AppShell({
  user,
  live,
  guest = false,
  tutorialRequired = false,
  headOf = [],
  children,
}: {
  user: ShellUser;
  live?: { title: string };
  /** Gastzugang (QR-Code der Präsentation): Hinweis auf die Testschule */
  guest?: boolean;
  /** Einführung noch nie abgeschlossen: öffnet sich sofort und lässt sich erst am Ende schließen. */
  tutorialRequired?: boolean;
  /** Klassen, deren Klassenvorstand die Person ist (eigener Reiter „Meine Klasse“) */
  headOf?: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const classHead = headOf.length > 0;
  const hasTabs = navigationFor(user.role, classHead).length > 1;
  const back = backLinkFor(user.role, pathname, classHead);
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 pt-3">
        <div className="mx-auto max-w-[90rem] px-3 sm:px-6 lg:px-8">
          <div className="glass-chrome flex h-14 items-center gap-4 rounded-full pl-4 pr-2 shadow-card">
            <Link href="/dashboard" aria-label="Zur Übersicht">
              <Logo />
            </Link>
            <Tabs role={user.role} classHead={classHead} className="ml-2 hidden sm:block" />
            <div className="ml-auto flex items-center gap-1">
              <HelpButton />
              <ThemeToggle />
              <AccountMenu user={user} guest={guest} headOf={headOf} />
            </div>
          </div>
          {guest && (
            <div className="mt-2 flex items-center gap-2 rounded-full bg-amber-500/15 py-1 pl-3.5 pr-1 text-[0.8125rem] text-amber-900 dark:text-amber-200">
              <FlaskConical className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">Gastzugang</span>
                <span className="hidden sm:inline"> · Testschule zum Ausprobieren, echte Daten bleiben unberührt</span>
                <span className="sm:hidden"> · Testschule</span>
              </span>
              <form action={logoutAction}>
                <button type="submit" className="rounded-full px-3 py-1 font-medium hover:bg-amber-500/20">
                  Beenden
                </button>
              </form>
            </div>
          )}
          {live && pathname !== "/dashboard" && (
            <Link
              href="/dashboard"
              className="mt-2 flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-[0_8px_20px_-8px_hsl(var(--primary)/0.7)]"
            >
              <Radio className="size-4 animate-pulse" /> {live.title} läuft gerade · Anwesenheit kontrollieren
            </Link>
          )}
        </div>
      </header>
      <main className={cn("mx-auto w-full max-w-[90rem] px-3 py-6 sm:px-6 sm:py-8 lg:px-8", hasTabs && "pb-28 sm:pb-8")}>
        {back && (
          <Link
            href={back.href}
            className="-ml-2 mb-3 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> {back.label}
          </Link>
        )}
        {children}
        <SiteFooter className="mt-12 border-t border-foreground/[0.06] pt-5" />
      </main>
      <BottomBar role={user.role} classHead={classHead} />
      <Toaster />
      <Tutorial role={user.role} firstName={user.firstName} lastName={user.lastName} required={tutorialRequired} />
    </div>
  );
}
