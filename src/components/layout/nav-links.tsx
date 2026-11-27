"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, CalendarDays, LayoutDashboard, ListChecks, UserCircle, Users } from "lucide-react";
import type { NavIcon, NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  modules: BookOpen,
  mine: ListChecks,
  users: Users,
  calendar: CalendarDays,
  reports: BarChart3,
  profile: UserCircle,
};

export function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-active text-accent-foreground"
                  : "text-sidebar-muted hover:bg-muted hover:text-sidebar-foreground",
              )}
            >
              <Icon className={cn("size-[18px] shrink-0", active ? "text-primary" : "group-hover:text-foreground")} />
              <span className="truncate">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
