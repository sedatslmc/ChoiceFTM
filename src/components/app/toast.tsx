"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Kurze Rückmeldung unten am Bildschirm ("Gespeichert"), die einen Seitenwechsel
 * übersteht. So kann eine Aktion direkt zur nächsten sinnvollen Seite springen,
 * ohne dass der Nutzer die Bestätigung verpasst.
 */
type Toast = { id: number; ok: boolean; message: string };

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(message: string, ok = true) {
  const id = nextId++;
  toasts = [...toasts.filter((t) => t.message !== message), { id, ok, message }].slice(-3);
  emit();
  setTimeout(() => dismiss(id), ok ? 4500 : 7000);
}

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Einmal im App-Rahmen eingebunden; zeigt alle Meldungen über der unteren Leiste. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-3 sm:bottom-6"
    >
      {list.map((t) => (
        <div
          key={t.id}
          role={t.ok ? "status" : "alert"}
          className={cn(
            "glass-thick pointer-events-auto flex max-w-md items-start gap-2.5 rounded-[16px] px-4 py-3 text-sm shadow-card animate-fade-in",
            t.ok ? "text-foreground" : "text-danger",
          )}
        >
          {t.ok ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span className="min-w-0 flex-1">{t.message}</span>
          <button type="button" onClick={() => dismiss(t.id)} className="-mr-1 rounded-full p-0.5 text-muted-foreground hover:text-foreground" aria-label="Meldung schließen">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

/**
 * Zeigt eine Meldung, die eine Server-Weiterleitung per URL-Parameter (z. B. `?gespeichert=1`)
 * mitgibt, als Toast und entfernt den Parameter wieder. So erscheint sie beim Neuladen
 * oder Zurückblättern nicht noch einmal.
 */
export function FlashToast({ param, message, ok = true }: { param: string; message: string; ok?: boolean }) {
  const params = useSearchParams();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (shown || !params.has(param)) return;
    setShown(true);
    toast(message, ok);
    // Nur die Adresszeile anpassen, ohne die Seite neu zu laden
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(window.history.state, "", url);
  }, [shown, params, param, message, ok]);
  return null;
}
