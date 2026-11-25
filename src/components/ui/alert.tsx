import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  info: { cls: "border-primary/20 bg-accent text-accent-foreground", Icon: Info },
  success: { cls: "border-success/20 bg-success-soft text-success", Icon: CircleCheck },
  warning: { cls: "border-warning/25 bg-warning-soft text-warning", Icon: TriangleAlert },
  error: { cls: "border-danger/20 bg-danger-soft text-danger", Icon: CircleAlert },
} as const;

export function Alert({
  tone = "info",
  className,
  children,
}: {
  tone?: keyof typeof tones;
  className?: string;
  children: React.ReactNode;
}) {
  const { cls, Icon } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm animate-fade-in", cls, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
