import { cn, initials } from "@/lib/utils";

const palette = [
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200",
];

export function Avatar({
  user,
  className,
}: {
  user: { firstName: string; lastName: string };
  className?: string;
}) {
  const seed = (user.firstName + user.lastName).split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        palette[seed % palette.length],
        className,
      )}
      aria-hidden
    >
      {initials(user)}
    </span>
  );
}
