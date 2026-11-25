"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award, BarChart3, BookOpen, CalendarDays, ClipboardCheck, Clock, Compass, GraduationCap,
  LayoutDashboard, ListChecks, Settings, UserCircle, Users, UsersRound,
} from "lucide-react";
import type { NavIcon, NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  modules: BookOpen,
  students: GraduationCap,
  teachers: UsersRound,
  enrollments: ListChecks,
  attendance: ClipboardCheck,
  reports: BarChart3,
  certificates: Award,
  settings: Settings,
  discover: Compass,
  hours: Clock,
  profile: UserCircle,
  users: Users,
};

export function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
        if (item.phase) {
          return (
            <li key={item.href}>
              <span
                className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-muted/60"
                title={`Wird in Phase ${item.phase} umgesetzt`}
              >
                <Icon className="size-[18px] shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                <span className="rounded-md border px-1.5 text-[10px] font-medium uppercase tracking-wide">
                  P{item.phase}
                </span>
              </span>
            </li>
          );
        }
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
