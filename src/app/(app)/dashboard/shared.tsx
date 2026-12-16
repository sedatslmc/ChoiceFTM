import Link from "next/link";
import { formatDayShort, formatTimeRange } from "@/lib/utils";
import { CardContent } from "@/components/ui/card";
import { ModuleIconTile } from "@/components/app/icon-tile";
import type { ModuleIconCols } from "@/lib/data";

export type UpcomingSession = { id: string; moduleId: string; title: string; location: string; startsAt: number; durationMinutes: number } & Partial<ModuleIconCols>;

export function SessionList({ sessions }: { sessions: UpcomingSession[] }) {
  if (!sessions.length) return <CardContent className="text-sm text-muted-foreground">Keine anstehenden Termine.</CardContent>;
  return (
    <ul className="divide-y border-t">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link href={`/module/${s.moduleId}`} className="flex items-center gap-4 px-5 py-3 hover:bg-foreground/[0.04] sm:px-6">
            <span className="w-28 shrink-0 text-sm">
              <span className="block font-medium">{formatDayShort(s.startsAt)}</span>
              <span className="text-xs text-muted-foreground">
                {formatTimeRange(s.startsAt, s.durationMinutes)}
              </span>
            </span>
            <ModuleIconTile m={s} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{s.title}</span>
              {s.location && <span className="block truncate text-xs text-muted-foreground">{s.location}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
