"use client";

import type { SchoolYear } from "@/db/schema";

/** Auswahl des Schuljahres (auch ältere für die Historie). Wechselt sofort beim Auswählen, ohne extra Knopf. */
export function YearSelect({ years, current, path }: { years: Pick<SchoolYear, "id" | "name" | "active">[]; current: string; path: string }) {
  if (years.length < 2) return null;
  return (
    <form action={path} className="flex items-center gap-2">
      <label htmlFor="jahr" className="text-sm text-muted-foreground">
        Schuljahr
      </label>
      <select
        id="jahr"
        name="jahr"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-9 rounded-full bg-foreground/[0.06] px-3 text-sm"
      >
        {years.map((y) => (
          <option key={y.id} value={y.id}>
            {y.name}
            {y.active ? " (aktiv)" : ""}
          </option>
        ))}
      </select>
    </form>
  );
}
