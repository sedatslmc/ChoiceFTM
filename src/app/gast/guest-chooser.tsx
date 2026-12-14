"use client";

import { useState, useTransition } from "react";
import { Backpack, ChevronRight, Loader2, Presentation, type LucideIcon } from "lucide-react";
import { enterGuestAction } from "@/server/guest-actions";

const ROLES: { role: "STUDENT" | "TEACHER"; label: string; hint: string; icon: LucideIcon }[] = [
  { role: "STUDENT", label: "Als Schüler/in", hint: "Module wählen, anmelden, Stunden und Zertifikate sehen", icon: Backpack },
  { role: "TEACHER", label: "Als Lehrperson", hint: "Robotik läuft gerade: Anwesenheit live erfassen", icon: Presentation },
];

export function GuestChooser() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const enter = (role: "STUDENT" | "TEACHER") => {
    setBusy(role);
    setError(null);
    start(async () => {
      const res = await enterGuestAction(role);
      // Erfolgreich: Weiterleitung zur Übersicht (kommt nicht zurück).
      if (res && !res.ok) {
        setError(res.message);
        setBusy(null);
      }
    });
  };
  return (
    <div className="space-y-2.5">
      {ROLES.map(({ role, label, hint, icon: Icon }) => (
        <button
          key={role}
          type="button"
          disabled={busy !== null}
          onClick={() => enter(role)}
          className="flex w-full items-center gap-3 rounded-[18px] bg-foreground/[0.05] p-3.5 text-left transition-[background-color,transform] hover:bg-foreground/[0.08] active:scale-[0.98] disabled:opacity-60"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[13px] bg-primary/10 text-primary">
            {busy === role ? <Loader2 className="size-5 animate-spin" /> : <Icon className="size-5" />}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block font-semibold">{label}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </button>
      ))}
      {error && <p className="rounded-[12px] bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
