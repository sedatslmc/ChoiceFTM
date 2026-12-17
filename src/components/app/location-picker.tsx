"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { compareRooms, FLOOR_LABELS, formatLocation, parseLocation, PLACE_LABELS, PLACES, roomsByFloor, type Place, type Room } from "@/lib/locations";
import { Input } from "@/components/ui/input";

/**
 * Ort eines Moduls: HTL Dornbirn (Räume aus der Liste, mehrere möglich), WIFI (Raum freiwillig)
 * oder Sonstiges (Ort selbst eintippen). Abgeschickt wird der fertige Text im Feld `location`.
 */
export function LocationPicker({ id, rooms, defaultValue, error }: { id: string; rooms: Room[]; defaultValue?: string; error?: string }) {
  const initial = parseLocation(defaultValue);
  const [place, setPlace] = useState<Place>(initial.place);
  // Gewählte Räume je Ort, damit ein Wechsel zwischen HTL und WIFI nichts verliert
  const [picked, setPicked] = useState<Record<Place, string[]>>({ HTL: [], WIFI: [], OTHER: [], [initial.place]: initial.rooms });
  const [other, setOther] = useState(initial.other);
  const [query, setQuery] = useState("");

  const chosen = picked[place];
  const list = rooms.filter((r) => r.place === place).map((r) => r.name);
  // Räume, die es nicht mehr gibt, bleiben sichtbar, bis man sie abwählt
  const all = [...new Set([...list, ...chosen])].sort(compareRooms);
  const q = query.trim().toLocaleLowerCase("de");
  const shown = all.filter((r) => !q || r.toLocaleLowerCase("de").includes(q));
  const toggle = (room: string) =>
    setPicked((p) => ({ ...p, [place]: p[place].includes(room) ? p[place].filter((r) => r !== room) : [...p[place], room].sort(compareRooms) }));
  const value = formatLocation({ place, rooms: chosen, other });

  return (
    <div className="space-y-3">
      <input type="hidden" name="location" value={value} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ort">
        {PLACES.map((p) => (
          <label
            key={p}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-foreground/[0.05] px-4 py-2 text-sm has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
          >
            <input
              type="radio"
              name="place"
              value={p}
              checked={place === p}
              onChange={() => {
                setPlace(p);
                setQuery("");
              }}
              className="size-4 accent-[hsl(var(--primary))]"
            />
            {PLACE_LABELS[p]}
          </label>
        ))}
      </div>

      {place === "OTHER" ? (
        <Input id={id} value={other} onChange={(e) => setOther(e.target.value)} placeholder="z. B. Kletterhalle Dornbirn, Rotkreuz-Haus" maxLength={120} />
      ) : (
        <div className="space-y-2 rounded-[18px] bg-foreground/[0.03] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              {chosen.length === 0
                ? place === "HTL"
                  ? "Raum wählen (mehrere möglich):"
                  : "Raum wählen (freiwillig, „WIFI“ allein genügt):"
                : `${chosen.length === 1 ? "Gewählt" : `${chosen.length} Räume gewählt`}:`}
            </p>
            {all.length > 12 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id={id} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Raum suchen …" className="h-9 w-44 pl-9" autoComplete="off" />
              </div>
            )}
          </div>
          {chosen.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Gewählte Räume">
              {chosen.map((r) => (
                <li key={r} className="inline-flex items-center gap-1 rounded-full bg-primary py-1 pl-3 pr-1.5 text-sm text-primary-foreground">
                  {r}
                  <button type="button" onClick={() => toggle(r)} className="rounded-full p-0.5 hover:bg-white/20" aria-label={`${r} abwählen`}>
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="max-h-72 space-y-3 overflow-y-auto pt-1" role="group" aria-label={`Räume ${PLACE_LABELS[place]}`}>
            {(place === "HTL" ? roomsByFloor(shown) : [{ floor: null, rooms: shown }]).map((g) => (
              <div key={g.floor ?? "all"} className="space-y-1.5">
                {g.floor && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{FLOOR_LABELS[g.floor]}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {g.rooms.map((r) => {
                    const on = chosen.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(r)}
                        className={
                          on
                            ? "rounded-full bg-primary/15 px-3 py-1 text-sm font-medium text-primary"
                            : "rounded-full bg-foreground/[0.06] px-3 py-1 text-sm hover:bg-foreground/[0.1]"
                        }
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!shown.length && <p className="text-sm text-muted-foreground">{all.length ? "Kein Raum gefunden." : "Noch keine Räume hinterlegt."}</p>}
          </div>
        </div>
      )}
      {error ? <p className="text-xs text-danger">{error}</p> : <p className="text-xs text-muted-foreground">Schüler sehen: {value || "—"}</p>}
    </div>
  );
}
