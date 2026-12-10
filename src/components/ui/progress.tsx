import { cn } from "@/lib/utils";

export function Progress({
  value,
  className,
  barClassName,
  label,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
}) {
  const v = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-foreground/[0.08]", className)}
    >
      <div
        className={cn("h-full rounded-full bg-primary transition-[width] duration-700 ease-out", barClassName)}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}
