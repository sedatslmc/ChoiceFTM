"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { renderSVG } from "uqr";
import { Laptop, Loader2, Lock, RotateCcw, Smartphone, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  closeGuestAccessAction,
  guestStatusAction,
  openGuestAccessAction,
  resetGuestWorldAction,
  type GuestPanelState,
} from "@/server/guest-actions";

const fmtTime = new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vienna" });

/**
 * Vollbild mit QR-Code für die Zuschauer einer Präsentation. Öffnet beim
 * Einblenden den Gastzugang (Testschule in eigener Datenbank) und zeigt live,
 * wie viele Gäste mitmachen.
 */
export function GuestQrOverlay({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<GuestPanelState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => setOrigin(window.location.origin), []);
  const url = origin ? `${origin}/gast` : "";
  const svg = useMemo(() => (url ? renderSVG(url, { ecc: "M", border: 2, whiteColor: "#ffffff", blackColor: "#0b0b0f" }) : ""), [url]);

  const run = useCallback(async (key: string, fn: () => Promise<GuestPanelState>) => {
    setBusy(key);
    try {
      setState(await fn());
    } catch {
      setState({ ok: false, message: "Das hat nicht geklappt. Bitte neu laden." });
    } finally {
      setBusy(null);
    }
  }, []);

  // Beim Einblenden öffnen, danach alle paar Sekunden die Zahlen auffrischen.
  useEffect(() => {
    void run("open", openGuestAccessAction);
    const t = setInterval(() => {
      guestStatusAction()
        .then(setState)
        .catch(() => {});
    }, 6000);
    return () => clearInterval(t);
  }, [run]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const ok = state?.ok ? state : null;
  const open = Boolean(ok?.openUntil);

  return createPortal(
    <div
      role="dialog"
      aria-label="QR-Code zum Ausprobieren"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-4 backdrop-blur-xl animate-fade-in print:hidden"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Schließen"
        className="absolute right-4 top-4 flex size-10 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground transition-colors hover:bg-foreground/[0.12] hover:text-foreground"
      >
        <X className="size-5" />
      </button>

      <div className="flex w-full max-w-5xl flex-col items-center gap-8 md:flex-row md:gap-14">
        <div className="flex shrink-0 flex-col items-center">
          <div className="relative">
            <div
              role="img"
              aria-label={url ? `QR-Code für ${url}` : "QR-Code"}
              className={cn(
                "size-[min(72vw,26rem)] overflow-hidden rounded-[32px] bg-white p-3 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)] transition-opacity md:size-[min(42vw,30rem)]",
                !open && "opacity-30",
              )}
              // renderSVG erzeugt reines SVG aus der eigenen URL
              dangerouslySetInnerHTML={{ __html: svg }}
            />
            {(!state || busy === "open") && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="size-10 animate-spin text-primary" />
              </div>
            )}
          </div>
          {/* Für alle, die lieber am Laptop testen: Link zum Abtippen oder Anklicken */}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full bg-foreground/[0.06] px-4 py-2 text-[clamp(1rem,1.6vw,1.375rem)] font-semibold tracking-[-0.01em] text-primary transition-colors hover:bg-foreground/[0.1]"
            >
              <Laptop className="size-5 shrink-0" />
              <span className="break-all">{url.replace(/^https?:\/\//, "")}</span>
            </a>
          )}
        </div>

        <div className="min-w-0 max-w-md text-center md:text-left">
          <p className="type-eyebrow text-primary">Live mitmachen</p>
          <h2 className="mt-1 text-[clamp(2rem,4.5vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em]">Probier ChoiceFTM selbst aus</h2>
          <ol className="mt-5 space-y-2 text-[1.0625rem] text-muted-foreground">
            <li>
              <span className="font-semibold text-foreground">1.</span> QR-Code mit dem Handy scannen oder den Link darunter am Laptop öffnen
            </li>
            <li>
              <span className="font-semibold text-foreground">2.</span> Schüler/in oder Lehrperson wählen
            </li>
            <li>
              <span className="font-semibold text-foreground">3.</span> Loslegen, ganz ohne Anmeldung
            </li>
          </ol>

          {ok && (
            <div className="mt-6 grid grid-cols-3 gap-2">
              <Stat value={ok.students} label="Gäste" />
              <Stat value={ok.liveEnrolled} label="in Robotik angemeldet" />
              <Stat value={ok.livePresent} label="heute anwesend" />
            </div>
          )}

          {state && !state.ok && (
            <p className="mt-6 rounded-[14px] bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{state.message}</p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm md:justify-start">
            {ok && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium",
                  open ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-foreground/[0.06] text-muted-foreground",
                )}
              >
                <span className={cn("size-1.5 rounded-full", open ? "animate-pulse bg-emerald-500" : "bg-muted-foreground")} />
                {open ? `Offen bis ${fmtTime.format(ok.openUntil!)}` : "Geschlossen"}
              </span>
            )}
            {ok && !open && (
              <SmallButton onClick={() => run("open", openGuestAccessAction)} busy={busy === "open"} icon={Users}>
                Wieder öffnen
              </SmallButton>
            )}
            {ok && open && (
              <SmallButton onClick={() => run("close", closeGuestAccessAction)} busy={busy === "close"} icon={Lock}>
                Schließen
              </SmallButton>
            )}
            {ok && (
              <SmallButton
                onClick={() => {
                  if (!confirmReset) return setConfirmReset(true);
                  setConfirmReset(false);
                  void run("reset", resetGuestWorldAction);
                }}
                busy={busy === "reset"}
                icon={RotateCcw}
                danger={confirmReset}
              >
                {confirmReset ? "Wirklich alles zurücksetzen?" : "Testschule zurücksetzen"}
              </SmallButton>
            )}
            {ok && open && (
              <a
                href="/gast"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                title="Öffnet die Testschule in diesem Browser. Mit „Beenden“ oben kommst du zurück."
              >
                <Smartphone className="size-4" /> Hier ausprobieren
              </a>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[18px] bg-foreground/[0.05] px-3 py-3 text-center md:text-left">
      <p className="text-3xl font-semibold tabular-nums tracking-[-0.03em]">{value}</p>
      <p className="mt-0.5 text-xs leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}

function SmallButton({
  onClick,
  busy,
  icon: Icon,
  danger,
  children,
}: {
  onClick: () => void;
  busy: boolean;
  icon: typeof Users;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors",
        danger ? "bg-red-500/15 text-red-700 dark:text-red-300" : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
      )}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
      {children}
    </button>
  );
}
