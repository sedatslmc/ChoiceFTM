/**
 * Abschlussregeln (Kapitel 7 der Spezifikation): keine Noten, nur
 * „Erfolgreich teilgenommen“, „Nicht erfolgreich abgeschlossen“ oder „Noch offen“.
 */
export type CompletionStatus = "OPEN" | "PASSED" | "FAILED";

/**
 * Vorschlag aus der Anwesenheit: Erst wenn alle Termine vorbei und erfasst sind,
 * entscheidet die Quote gegen das Erfolgskriterium des Moduls (Standard 80 %).
 */
export function suggestCompletion(input: {
  quota: number | null;
  minAttendance: number;
  sessionsTotal: number;
  sessionsRecorded: number;
}): CompletionStatus {
  if (input.sessionsTotal === 0 || input.sessionsRecorded < input.sessionsTotal) return "OPEN";
  if (input.quota === null) return "OPEN";
  return input.quota >= input.minAttendance ? "PASSED" : "FAILED";
}

/** Lesbare Zertifikatsnummer, z. B. FTM-2026-7K3QX9 (ohne verwechselbare Zeichen). */
export function certificateSerial(year: number, random: Uint8Array): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const code = Array.from(random.slice(0, 6), (b) => alphabet[b % alphabet.length]).join("");
  return `FTM-${year}-${code}`;
}
