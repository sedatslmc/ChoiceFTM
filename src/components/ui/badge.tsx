import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "bg-foreground/[0.07] text-muted-foreground",
        primary: "bg-primary/[0.14] text-primary",
        success: "bg-success/[0.14] text-success",
        warning: "bg-warning/[0.14] text-warning",
        danger: "bg-danger/[0.14] text-danger",
        outline: "border border-foreground/[0.12] text-muted-foreground",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}
