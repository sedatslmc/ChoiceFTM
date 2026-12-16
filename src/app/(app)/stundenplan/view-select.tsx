"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/input";

/** Auswahl, wessen Stundenplan gezeigt wird (eigene Module, alle oder eine Klasse). Wechselt sofort. */
export function ViewSelect({ options, value, week }: { options: { value: string; label: string }[]; value: string; week: string }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Anzeigen:</span>
      <Select
        value={value}
        aria-label="Stundenplan anzeigen für"
        className="h-9 w-auto min-w-[10rem]"
        onChange={(e) => {
          const params = new URLSearchParams({ woche: week });
          if (e.target.value) params.set("ansicht", e.target.value);
          router.push(`/stundenplan?${params}`);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
