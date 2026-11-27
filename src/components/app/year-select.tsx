import type { SchoolYear } from "@/db/schema";

/** Auswahl des Schuljahres (auch ältere für die Historie). Funktioniert ohne JavaScript. */
export function YearSelect({ years, current, path }: { years: SchoolYear[]; current: string; path: string }) {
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
        className="h-9 rounded-lg border border-input bg-surface px-2 text-sm"
      >
        {years.map((y) => (
          <option key={y.id} value={y.id}>
            {y.name}
            {y.active ? " (aktiv)" : ""}
          </option>
        ))}
      </select>
      <button type="submit" className="h-9 rounded-lg border bg-surface px-3 text-sm hover:bg-muted">
        Anzeigen
      </button>
    </form>
  );
}
