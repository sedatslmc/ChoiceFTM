import Link from "next/link";
import { PERIODS } from "@/lib/periods";
import { cn } from "@/lib/utils";

export type TrackBlock = { first: number; last: number; label: string; hsl: string; href?: string };

/** Spalte im Raster: 11 Schulstunden plus zwei schmale Spalten für die Pausen (nach der 2. und 8. Stunde). */
const col = (n: number) => (n <= 2 ? n : n <= 8 ? n + 1 : n + 2);
const TEMPLATE = "repeat(2,minmax(0,1fr)) 0.375rem repeat(6,minmax(0,1fr)) 0.375rem repeat(3,minmax(0,1fr))";

/**
 * Leiste mit den 11 Schulstunden eines Tages; Module erscheinen als farbige Blöcke über den
 * Stunden, in denen sie stattfinden. Darunter die Stundennummern (und auf Wunsch die Uhrzeiten).
 */
export function PeriodTrack({ blocks, times, className }: { blocks: TrackBlock[]; times?: boolean; className?: string }) {
  return (
    <div className={cn("w-full", className)}>
      <div className="grid gap-x-[3px]" style={{ gridTemplateColumns: TEMPLATE }}>
        {/* Freie Stunden als graue Felder; belegte zeigt nur der Block, damit keine Fugen durchscheinen */}
        {PERIODS.filter((p) => !blocks.some((b) => p.n >= b.first && p.n <= b.last)).map((p) => (
          <div key={p.n} className="h-10 rounded-md bg-foreground/[0.05]" style={{ gridRow: 1, gridColumn: col(p.n) }} />
        ))}
        {blocks.map((b) => {
          const style = { gridRow: 1, gridColumn: `${col(b.first)} / ${col(b.last) + 1}`, "--cat": b.hsl } as React.CSSProperties;
          const className =
            "z-[1] flex h-10 min-w-0 items-center overflow-hidden rounded-md border-l-[3px] border-[hsl(var(--cat))] bg-[hsl(var(--cat)/0.18)] px-2 text-xs font-medium text-foreground";
          return b.href ? (
            <Link key={`${b.label}-${b.first}`} href={b.href} style={style} className={cn(className, "hover:bg-[hsl(var(--cat)/0.28)]")} title={b.label}>
              <span className="truncate">{b.label}</span>
            </Link>
          ) : (
            <div key={`${b.label}-${b.first}`} style={style} className={className} title={b.label}>
              <span className="truncate">{b.label}</span>
            </div>
          );
        })}
        {PERIODS.map((p) => {
          const active = blocks.some((b) => p.n >= b.first && p.n <= b.last);
          return (
            <div key={`n${p.n}`} className="pt-1 text-center leading-tight" style={{ gridRow: 2, gridColumn: col(p.n) }}>
              <span className={cn("tabular block text-[0.6875rem]", active ? "font-semibold text-foreground" : "text-muted-foreground")}>{p.n}.</span>
              {times && <span className="tabular hidden text-[0.625rem] text-muted-foreground md:block">{p.from}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
