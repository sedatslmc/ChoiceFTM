import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  info: { cls: "border-primary/20 bg-primary/[0.1] text-foreground [&>svg]:text-primary", Icon: Info },
  success: { cls: "border-success/20 bg-success/[0.1] text-success", Icon: CircleCheck },
  warning: { cls: "border-warning/25 bg-warning/[0.1] text-warning", Icon: TriangleAlert },
  error: { cls: "border-danger/20 bg-danger/[0.1] text-danger", Icon: CircleAlert },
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
      className={cn("flex items-start gap-2.5 rounded-[14px] border px-3.5 py-3 text-sm animate-fade-in", cls, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
