import type { TrafficLight } from "@/lib/attendance-rules";
import { LIGHT_DOT, LIGHT_LABELS } from "@/lib/attendance-ui";
import { cn } from "@/lib/utils";

/** Ampel mit Quote, z. B. ● 85 % */
export function Light({ light, quota, className }: { light: TrafficLight; quota: number | null; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm tabular", className)} title={`Ampel: ${LIGHT_LABELS[light]}`}>
      <span className={cn("size-2.5 rounded-full", LIGHT_DOT[light])} aria-hidden />
      <span className="sr-only">{LIGHT_LABELS[light]}:</span>
      {quota === null ? "–" : `${quota} %`}
    </span>
  );
}
