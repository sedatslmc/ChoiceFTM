"use client";

import { useRouter } from "next/navigation";

/**
 * Dropdown, dessen Optionen Links sind: Auswählen springt sofort zur Adresse (ohne extra Knopf,
 * ohne nach oben zu scrollen). Für Filter, die als URL-Parameter gespeichert sind.
 */
export function LinkSelect({ id, label, value, options }: { id: string; label: string; value: string; options: { href: string; label: string }[] }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => router.push(e.currentTarget.value, { scroll: false })}
        className="h-9 max-w-full rounded-full bg-foreground/[0.06] px-3 text-sm"
      >
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
