import { cn } from "@/lib/utils";
import { colorClasses, iconComponent, iconLabel, moduleIcon, type IconFields } from "@/lib/icons";

const SIZES = {
  xs: { box: "size-5 rounded-md", icon: "size-3" },
  sm: { box: "size-8 rounded-[10px]", icon: "size-4" },
  md: { box: "size-10 rounded-xl", icon: "size-5" },
  lg: { box: "size-14 rounded-2xl", icon: "size-7" },
} as const;

/** Farbiges Kästchen mit Icon (Kategorie- oder Modul-Icon). */
export function IconTile({
  icon,
  color,
  size = "sm",
  className,
  label,
}: {
  icon: string | null | undefined;
  color: string | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
  /** Für Screenreader; ohne Angabe ist das Icon nur Schmuck. */
  label?: string;
}) {
  const Icon = iconComponent(icon);
  const s = SIZES[size];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", s.box, colorClasses(color).tile, className)}
      {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}
    >
      <Icon className={s.icon} strokeWidth={2} />
    </span>
  );
}

/** Icon eines Moduls (eigenes Icon, sonst passend zum Titel, sonst Kategorie). */
export function ModuleIconTile({ m, size, className }: { m: IconFields; size?: keyof typeof SIZES; className?: string }) {
  const { icon, color } = moduleIcon(m);
  return <IconTile icon={icon} color={color} size={size} className={className} />;
}

export { iconLabel };
