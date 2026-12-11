"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, CalendarRange, Info, House, LayoutGrid, LogOut, MonitorPlay, Moon, Plus, Sun, UserCircle, Users, type LucideIcon } from "lucide-react";
import type { Role } from "@/db/schema";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { activeHref, NAVIGATION } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/server/auth-actions";
import { Avatar } from "@/components/ui/avatar";
import { PRESENTER_EVENT } from "@/lib/presenter-event";

type MenuUser = { firstName: string; lastName: string; email: string; role: Role };
type Entry = { href: string; label: string; icon: LucideIcon };

const NAV_ICONS: Record<string, LucideIcon> = { "/dashboard": House, "/module": LayoutGrid, "/benutzer": Users, "/zertifikate": Award };

/** Schnellaktionen je Rolle (zusätzlich zu den Reitern). */
const QUICK: Record<Role, Entry[]> = {
  ADMIN: [
    { href: "/module/neu", label: "Neues Modul", icon: Plus },
    { href: "/schuljahre", label: "Schuljahre", icon: CalendarRange },
  ],
  TEACHER: [{ href: "/module/neu", label: "Neues Modul", icon: Plus }],
  STUDENT: [],
};

const CLOSE_DELAY_MS = 260;

/**
 * Seitenmenü am rechten Bildschirmrand (Desktop): ein feiner Glasstrich, der beim
 * Heranfahren mit der Maus an den rechten Rand ein kleines Liquid-Glass-Menü
 * aufklappt. Per Tastatur oder Touch öffnet ein Klick auf den Strich, Escape schließt.
 */
export function EdgeMenu({ user, presenter }: { user: MenuUser; presenter?: { active: boolean } }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const nav: Entry[] = NAVIGATION[user.role].map((i) => ({ href: i.href, label: i.label, icon: NAV_ICONS[i.href] ?? House }));
  const active = activeHref(NAVIGATION[user.role], pathname);

  const show = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  }, []);
  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  }, []);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (!panelRef.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest("[data-edge-handle]")) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function toggleTheme() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  }

  const item = (e: Entry, on = false) => (
    <Link
      key={e.href}
      href={e.href}
      aria-current={on ? "page" : undefined}
      className={cn("edge-item group", on && "edge-item-active")}
    >
      <span className="edge-icon">
        <e.icon className="size-[17px]" strokeWidth={on ? 2.2 : 1.9} aria-hidden />
      </span>
      <span className="truncate">{e.label}</span>
    </Link>
  );

  return (
    <div className="hidden sm:block" onMouseLeave={hide}>
      {/* Unsichtbare Fühlzone am rechten Rand */}
      <div aria-hidden className="fixed inset-y-0 right-0 z-40 w-6" onMouseEnter={show} />

      {/* Der Strich */}
      <button
        type="button"
        data-edge-handle
        aria-label="Schnellmenü öffnen"
        aria-expanded={open}
        aria-controls="edge-menu"
        onMouseEnter={show}
        onClick={() => setOpen((o) => !o)}
        className={cn("edge-handle fixed right-3 top-1/2 z-40 -translate-y-1/2", open && "edge-handle-open")}
      >
        <span className="edge-handle-line" data-active={presenter?.active || undefined} />
      </button>

      {/* Das Menü */}
      <div
        id="edge-menu"
        ref={panelRef}
        role="dialog"
        aria-label="Schnellmenü"
        onMouseEnter={show}
        data-open={open || undefined}
        className="edge-panel liquid-glass fixed right-5 top-1/2 z-50 w-[15.5rem] rounded-[26px] p-2"
        inert={!open}
      >
        <div className="flex items-center gap-3 px-2.5 pb-2.5 pt-1.5">
          <Avatar user={user} className="size-9" />
          <div className="min-w-0">
            <p className="truncate text-[0.8125rem] font-semibold leading-tight">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-[0.6875rem] text-muted-foreground">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>
        <div className="edge-sep" />
        <nav aria-label="Schnellnavigation" className="flex flex-col gap-0.5 py-1.5">
          {nav.map((e) => item(e, active === e.href))}
        </nav>
        {QUICK[user.role].length > 0 && (
          <>
            <div className="edge-sep" />
            <div className="flex flex-col gap-0.5 py-1.5">{QUICK[user.role].map((e) => item(e, pathname === e.href))}</div>
          </>
        )}
        <div className="edge-sep" />
        <div className="flex flex-col gap-0.5 pt-1.5">
          {item({ href: "/profil", label: "Mein Profil", icon: UserCircle }, pathname === "/profil")}
          {presenter && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event(PRESENTER_EVENT));
              }}
              className="edge-item group"
            >
              <span className="edge-icon">
                <MonitorPlay className="size-[17px]" strokeWidth={1.9} aria-hidden />
              </span>
              Präsentationsmodus
              {presenter.active && <span className="ml-auto size-1.5 rounded-full bg-[#ff9f0a]" aria-label="aktiv" />}
            </button>
          )}
          {item({ href: "/ueber", label: "Über ChoiceFTM", icon: Info })}
          <button type="button" onClick={toggleTheme} className="edge-item group">
            <span className="edge-icon">
              <Moon className="size-[17px] dark:hidden" strokeWidth={1.9} aria-hidden />
              <Sun className="hidden size-[17px] dark:block" strokeWidth={1.9} aria-hidden />
            </span>
            <span className="dark:hidden">Dunkles Design</span>
            <span className="hidden dark:inline">Helles Design</span>
          </button>
          <form action={logoutAction}>
            <button type="submit" className="edge-item group w-full">
              <span className="edge-icon">
                <LogOut className="size-[17px]" strokeWidth={1.9} aria-hidden />
              </span>
              Abmelden
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
