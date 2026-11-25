/**
 * Reine Regeln für Anmeldung und Zuteilung (Kapitel 5 der Spezifikation),
 * ohne Datenbankzugriff, damit sie einfach testbar sind.
 */

export type PhaseState = "PLANNED" | "OPEN" | "CLOSED";

/**
 * Zustand einer Anmeldephase zum Zeitpunkt `now`.
 * Eine Phase öffnet und schließt automatisch nach ihrem Zeitraum; die
 * Administration kann sie zusätzlich vorzeitig schließen (status = CLOSED).
 */
export function phaseState(phase: { opensAt: Date; closesAt: Date; status: string }, now = Date.now()): PhaseState {
  if (phase.status === "CLOSED" || now >= phase.closesAt.getTime()) return "CLOSED";
  if (now >= phase.opensAt.getTime()) return "OPEN";
  return "PLANNED";
}

export type AllocationMode = "FIRST_COME_FIRST_SERVED" | "ADMIN_ONLY";

/**
 * Status einer neuen Schüleranmeldung.
 * - First come, first served: freier Platz → zugeordnet, sonst Warteliste (falls aktiv).
 * - Nur Administration: Anmeldung wird als Wunsch gespeichert und später zugeteilt.
 * `null` bedeutet: keine Anmeldung möglich (ausgebucht, keine Warteliste).
 */
export function initialEnrollmentStatus(input: {
  mode: AllocationMode;
  assigned: number;
  maxParticipants: number;
  waitlistEnabled: boolean;
}): "ASSIGNED" | "REGISTERED" | "WAITLISTED" | null {
  if (input.mode === "ADMIN_ONLY") return "REGISTERED";
  if (input.assigned < input.maxParticipants) return "ASSIGNED";
  return input.waitlistEnabled ? "WAITLISTED" : null;
}

/**
 * Verteilt offene Anmeldungen eines Moduls nach Anmeldezeitpunkt auf die
 * freien Plätze. Wer keinen Platz bekommt, landet auf der Warteliste bzw.
 * gilt als nicht zugeteilt.
 */
export function allocateByArrival<T extends { id: string; registeredAt: Date }>(
  pending: T[],
  freeSeats: number,
  waitlistEnabled: boolean,
): { assign: T[]; waitlist: T[]; reject: T[] } {
  const sorted = [...pending].sort((a, b) => a.registeredAt.getTime() - b.registeredAt.getTime() || a.id.localeCompare(b.id));
  const seats = Math.max(0, freeSeats);
  const assign = sorted.slice(0, seats);
  const rest = sorted.slice(seats);
  return waitlistEnabled ? { assign, waitlist: rest, reject: [] } : { assign, waitlist: [], reject: rest };
}

/** Überschneiden sich zwei Zeiträume (halboffene Intervalle)? */
export function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}
