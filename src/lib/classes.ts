/**
 * Klassenliste eines Schuljahres. Die Administration pflegt sie als Text
 * (eine Klasse pro Zeile oder durch Komma getrennt); Schüler wählen daraus.
 */
export function parseClasses(input: string | null | undefined): string[] {
  const list = (input ?? "")
    .split(/[\n,;]+/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => c.slice(0, 20));
  return [...new Set(list)].sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
}

/** Für die Datenbank: eine Klasse pro Zeile, leer = null. */
export function serializeClasses(input: string | null | undefined): string | null {
  const list = parseClasses(input);
  return list.length ? list.join("\n") : null;
}
