/**
 * Orte für Module: Die meisten Module finden in der HTL Dornbirn statt (Räume aus der Liste wählen),
 * einige im WIFI (Raum optional), der Rest unter „Sonstiges“ mit frei eingegebenem Ort.
 * Die Räume stehen in der Tabelle `rooms` und werden von der Administration unter /raeume gepflegt.
 *
 * Gespeichert wird ein lesbarer Text in `modules.location`, z. B. „HTL Dornbirn – 102, 116a“,
 * „WIFI – ba1“, „WIFI“ oder „Kletterhalle Dornbirn“. `parseLocation` liest ihn fürs Bearbeiten
 * wieder in die Auswahl zurück.
 */

/** Orte mit eigener Raumliste */
export const ROOM_PLACES = ["HTL", "WIFI"] as const;
export type RoomPlace = (typeof ROOM_PLACES)[number];

export const PLACES = [...ROOM_PLACES, "OTHER"] as const;
export type Place = (typeof PLACES)[number];

export const PLACE_LABELS: Record<Place, string> = { HTL: "HTL Dornbirn", WIFI: "WIFI", OTHER: "Sonstiges" };

export type Room = { id: string; place: RoomPlace; name: string };

export type LocationChoice = { place: Place; rooms: string[]; other: string };

const SEP = " – ";

/** Räume natürlich sortiert: Nummern nach Zahlenwert (7, 17, 102, 106a), danach Namen. */
export function compareRooms(a: string, b: string): number {
  const na = /^\d/.test(a);
  const nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  return a.localeCompare(b, "de", { numeric: true, sensitivity: "base" }) || a.localeCompare(b);
}

/** Auswahl → gespeicherter Text. */
export function formatLocation({ place, rooms, other }: LocationChoice): string {
  if (place === "OTHER") return other.trim();
  const picked = [...new Set(rooms.map((r) => r.trim()).filter(Boolean))].sort(compareRooms);
  return picked.length ? `${PLACE_LABELS[place]}${SEP}${picked.join(", ")}` : PLACE_LABELS[place];
}

/**
 * Gespeicherter Text → Auswahl (fürs Bearbeiten). Räume, die es inzwischen nicht mehr gibt,
 * bleiben gewählt, bis man sie abwählt. Leer (neues Modul) = HTL Dornbirn, dort sind ~90 % der Module.
 */
export function parseLocation(text: string | null | undefined): LocationChoice {
  const value = (text ?? "").trim();
  if (!value) return { place: "HTL", rooms: [], other: "" };
  for (const place of ROOM_PLACES) {
    const label = PLACE_LABELS[place];
    if (value === label) return { place, rooms: [], other: "" };
    if (value.startsWith(label + SEP)) {
      const rooms = value.slice(label.length + SEP.length).split(",").map((r) => r.trim()).filter(Boolean);
      return { place, rooms, other: "" };
    }
  }
  return { place: "OTHER", rooms: [], other: value };
}

/** Name eines Raums prüfen (für die Administration). Fehlertext oder null. */
export function roomNameError(name: string): string | null {
  if (!name) return "Bitte einen Raumnamen angeben.";
  if (name.length > 40) return "Höchstens 40 Zeichen.";
  if (name.includes(",")) return "Der Name darf kein Komma enthalten.";
  return null;
}

/** Stockwerke der HTL Dornbirn für die Raumauswahl */
export const FLOORS = ["EG", "OG1", "OG2", "OTHER"] as const;
export type Floor = (typeof FLOORS)[number];
export const FLOOR_LABELS: Record<Floor, string> = { EG: "Erdgeschoss", OG1: "1. Stock", OG2: "2. Stock", OTHER: "Sonstiges" };

/**
 * Stockwerk eines HTL-Raums aus dem Namen: ein- und zweistellige Nummern (7, 35a, 40_G1) = Erdgeschoss,
 * 100er = 1. Stock (dazu die Turnsäle TS1, TS2), 200er = 2. Stock, alles andere = Sonstiges.
 */
export function floorOf(name: string): Floor {
  if (/^ts\d/i.test(name)) return "OG1";
  const digits = /^\d+/.exec(name)?.[0];
  if (!digits) return "OTHER";
  if (digits.length <= 2) return "EG";
  if (digits.length === 3 && digits[0] === "1") return "OG1";
  if (digits.length === 3 && digits[0] === "2") return "OG2";
  return "OTHER";
}

/** HTL-Räume nach Stockwerk gruppiert (leere Gruppen fallen weg). */
export function roomsByFloor(names: string[]): { floor: Floor; rooms: string[] }[] {
  return FLOORS.map((floor) => ({ floor, rooms: names.filter((n) => floorOf(n) === floor) })).filter((g) => g.rooms.length);
}
