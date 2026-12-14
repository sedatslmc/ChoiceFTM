"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { CREATORS } from "@/lib/creators";


/**
 * Credits-Karte: Glas mit umlaufendem Lichtrand. Beim Hovern hebt sich die Karte,
 * der Lichtrand läuft schneller, ein Glanzpunkt folgt dem Zeiger, die drei Avatare
 * fächern sich auf und über den Titel läuft ein Farbverlauf.
 */
export function CreditsCard({ compact = false, className }: { compact?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
  }

  return (
    <div className={cn("credits-stage", className)}>
      <div ref={ref} onPointerMove={onMove} className={cn("credits-card group", compact && "credits-compact")}>
        <span aria-hidden className="credits-glare" />
        <div className="relative flex items-center gap-4">
          <div className="credits-avatars" aria-hidden>
            {CREATORS.map((c, i) => (
              <span key={c.name} className="credits-avatar" style={{ "--h": c.hue, "--i": i } as React.CSSProperties}>
                {c.initials}
                {/* eslint-disable-next-line @next/next/no-img-element -- kleines statisches Foto, kein Optimierer nötig */}
                <img src={c.photo} alt="" width={128} height={128} loading="lazy" decoding="async" className="credits-photo" />
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="credits-eyebrow">Erstellt von</p>
            {compact ? (
              <p className="credits-names text-[0.8125rem]">{CREATORS.map((c) => c.name).join(" · ")}</p>
            ) : (
              <p className="credits-title">ChoiceFTM</p>
            )}
          </div>
        </div>
        {!compact && (
          <ul className="relative mt-5 grid gap-2 sm:grid-cols-3">
            {CREATORS.map((c, i) => (
              <li key={c.name} className="credits-person" style={{ "--h": c.hue, "--i": i } as React.CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element -- kleines statisches Foto */}
                <img src={c.photo} alt="" width={64} height={64} loading="lazy" decoding="async" className="credits-person-photo" />
                <span className="truncate">{c.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
