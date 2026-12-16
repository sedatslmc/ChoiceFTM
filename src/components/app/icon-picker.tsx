"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Search, Wand2 } from "lucide-react";
import { COLOR_NAMES, ICON_COLORS, ICON_GROUPS, iconLabel, type IconColor } from "@/lib/icons";
import { cn } from "@/lib/utils";
import { IconTile } from "./icon-tile";

/**
 * Auswahl eines Icons (und bei Kategorien einer Farbe). Schickt `icon` (und `color`) als
 * versteckte Felder mit dem Formular. Mit `auto` gibt es die Wahl „Automatisch“ (leerer Wert):
 * Das Modul zeigt dann ein Icon passend zum Titel oder das Icon der Kategorie.
 */
export function IconPicker({
  name = "icon",
  defaultIcon,
  color,
  colorName,
  defaultColor,
  auto,
  id,
}: {
  name?: string;
  defaultIcon: string;
  /** Farbe der Vorschau, wenn die Farbe nicht hier gewählt wird (Module: Farbe der Kategorie). */
  color?: string;
  /** Feldname für die Farbwahl (nur Kategorien). */
  colorName?: string;
  defaultColor?: string;
  /** Icon, das „Automatisch“ gerade ergibt. */
  auto?: string;
  id?: string;
}) {
  const [icon, setIcon] = useState(defaultIcon);
  const [chosenColor, setColor] = useState(defaultColor ?? color ?? "slate");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const shownColor = colorName ? chosenColor : (color ?? "slate");
  const shown = icon || auto || "sparkles";
  const q = query.trim().toLowerCase();

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={icon} />
      {colorName && <input type="hidden" name={colorName} value={chosenColor} />}
      <button
        type="button"
        id={id}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 rounded-[12px] bg-foreground/[0.06] p-1.5 pr-3 text-left text-sm transition-colors hover:bg-foreground/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
      >
        <IconTile icon={shown} color={shownColor} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{iconLabel(shown)}</span>
          <span className="block text-xs text-muted-foreground">
            {auto !== undefined && !icon ? "Automatisch passend zum Titel · ändern" : colorName ? "Icon und Farbe ändern" : "Icon ändern"}
          </span>
        </span>
        {open ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="space-y-4 rounded-[18px] border bg-surface p-3 shadow-sm">
          {colorName && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Farbe</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Farbe">
                {COLOR_NAMES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={chosenColor === c}
                    aria-label={ICON_COLORS[c].label}
                    title={ICON_COLORS[c].label}
                    onClick={() => setColor(c as IconColor)}
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition",
                      ICON_COLORS[c].swatch,
                      chosenColor === c ? "ring-2 ring-foreground" : "hover:scale-110",
                    )}
                  >
                    {chosenColor === c && <Check className="size-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Icon suchen, z. B. Musik"
              aria-label="Icon suchen"
              className="h-9 w-full rounded-[10px] bg-foreground/[0.06] pl-9 pr-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            />
          </div>
          <div className="max-h-72 space-y-3 overflow-y-auto pr-1" role="radiogroup" aria-label="Icon">
            {auto !== undefined && !q && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Passend zum Titel</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1">
                  <IconChoice selected={!icon} label="Automatisch" onPick={() => setIcon("")}>
                    <span className="relative">
                      <IconTile icon={auto || "sparkles"} color={shownColor} size="sm" />
                      <Wand2 className="absolute -right-1.5 -top-1.5 size-4 rounded-full bg-surface p-0.5 text-primary" />
                    </span>
                  </IconChoice>
                </div>
              </div>
            )}
            {ICON_GROUPS.map((g) => {
              const entries = Object.entries(g.icons).filter(([key, v]) => !q || v.label.toLowerCase().includes(q) || key.includes(q));
              if (!entries.length) return null;
              return (
                <div key={g.label}>
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">{g.label}</p>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1">
                    {entries.map(([key, v]) => (
                      <IconChoice key={key} selected={icon === key} label={v.label} onPick={() => setIcon(key)}>
                        <IconTile icon={key} color={shownColor} size="sm" />
                      </IconChoice>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={() => setOpen(false)} className="text-sm font-medium text-primary hover:underline">
              Fertig
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function IconChoice({ selected, label, onPick, children }: { selected: boolean; label: string; onPick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={cn(
        "flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-[0.6875rem] leading-tight transition-colors",
        selected ? "bg-primary/[0.12] font-semibold text-primary ring-1 ring-primary/40" : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
      )}
    >
      {children}
      <span className="line-clamp-1 text-center">{label}</span>
    </button>
  );
}
