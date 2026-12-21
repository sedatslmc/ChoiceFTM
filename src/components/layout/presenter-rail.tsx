"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Backpack,
  ChevronsUpDown,
  Clock3,
  EyeOff,
  Flag,
  Loader2,
  MonitorPlay,
  Presentation,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Sunrise,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/db/schema";
import { cn } from "@/lib/utils";
import { utcToZoned, zonedToUtc } from "@/lib/time";
import { presenterPeopleAction, setClockAction, setPresenterAction, viewAsAction } from "@/server/presenter-actions";
import { Avatar } from "@/components/ui/avatar";
import { GuestQrOverlay } from "./guest-qr";

type Person = { id: string; firstName: string; lastName: string; role: Role; className: string | null };

export type PresenterData = {
  adminName: string;
  viewing: { id: string; role: Role; name: string; className: string | null };
  preferred: { TEACHER: string | null; STUDENT: string | null };
  clockOffset: number;
  jumps: { key: "live" | "start" | "sem1" | "year"; label: string; hint: string; at: number }[];
};

const RETRACT_MS = 650;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const TZ = "Europe/Vienna";

const VIEWS: { role: Role; label: string; icon: LucideIcon }[] = [
  { role: "ADMIN", label: "Admin", icon: ShieldCheck },
  { role: "TEACHER", label: "Lehrer", icon: Presentation },
  { role: "STUDENT", label: "Schüler", icon: Backpack },
];

const JUMP_ICONS: Record<PresenterData["jumps"][number]["key"], LucideIcon> = { live: Radio, start: Sunrise, sem1: Flag, year: Award };

const fmtDay = new Intl.DateTimeFormat("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
const fmtShort = new Intl.DateTimeFormat("de-AT", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const fmtTime = new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const fmtSec = new Intl.DateTimeFormat("de-AT", { second: "2-digit", timeZone: TZ });

/** Abstand zur echten Zeit, kurz und lesbar („+3 T 4 Std“). */
function describeOffset(ms: number): string {
  const sign = ms < 0 ? "−" : "+";
  let rest = Math.abs(ms);
  const d = Math.floor(rest / DAY);
  rest -= d * DAY;
  const h = Math.floor(rest / HOUR);
  const m = Math.round((rest - h * HOUR) / MIN);
  const parts = [d && `${d} T`, h && `${h} Std`, !d && m && `${m} Min`].filter(Boolean);
  return `${sign}${parts.join(" ") || "0 Min"}`;
}

/**
 * Tools: schmaler Glas-Strich am rechten Bildschirmrand. Fährt die Maus
 * an den rechten Rand (oder tippt man den Strich an), klappt ein kleines Menü auf:
 * Ansicht wechseln (Admin / Lehrer / Schüler) und Demo-Uhr verstellen.
 * Tastatur: Alt + P öffnet und schließt, Esc schließt.
 */
export function PresenterRail({ data }: { data: PresenterData }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [now, setNow] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [qr, setQr] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const offset = data.clockOffset;
  const shifted = offset !== 0;
  const impersonating = data.viewing.role !== "ADMIN";

  // Uhr läuft nur, solange das Menü offen ist.
  useEffect(() => {
    if (!open) return;
    const tick = () => setNow(Date.now() + offset);
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [open, offset]);

  // Eingabefeld mit der aktuellen Demo-Zeit vorbelegen.
  useEffect(() => {
    if (!open) return;
    const { day, time } = utcToZoned(new Date(Date.now() + offset));
    setCustom(`${day}T${time}`);
  }, [open, offset]);

  const show = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(true);
  }, []);

  const hideSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Solange ein Feld im Menü den Fokus hat (z. B. Datumsauswahl), offen lassen.
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && panel.current?.contains(active)) return;
      setOpen(false);
      setPicker(false);
    }, RETRACT_MS);
  }, []);

  const close = useCallback(() => {
    clearTimeout(timer.current);
    (document.activeElement as HTMLElement | null)?.blur?.();
    setOpen(false);
    setPicker(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyP") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape" && open) close();
    };
    const onPointer = (e: PointerEvent) => {
      if (open && panel.current && !panel.current.contains(e.target as Node) && !(e.target as HTMLElement).closest("[data-presenter-edge]")) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const run = (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    setError(null);
    startTransition(async () => {
      try {
        const res = (await fn()) as { ok?: boolean; message?: string } | undefined;
        if (res && res.ok === false) setError(res.message ?? "Das hat nicht geklappt.");
        else after?.();
      } catch {
        setError("Das hat nicht geklappt. Bitte neu laden.");
      } finally {
        setBusy(null);
        router.refresh();
      }
    });
  };

  const viewAs = (id: string | null, key: string) =>
    run(key, () => viewAsAction(id), () => {
      setPicker(false);
      setQuery("");
      if (pathname !== "/dashboard") router.push("/dashboard");
    });

  const pickRole = (role: Role) => {
    if (role === data.viewing.role && role !== "ADMIN") return setPicker((p) => !p);
    if (role === "ADMIN") return viewAs(null, "ADMIN");
    const id = data.preferred[role];
    if (id) viewAs(id, role);
    else setError(role === "TEACHER" ? "Es gibt noch keine Lehrperson." : "Es gibt noch keine Schüler.");
  };

  const setClock = (target: number | null, key: string) => run(key, () => setClockAction(target));

  // Personenliste erst laden, wenn die Auswahl aufgeklappt wird.
  useEffect(() => {
    if (!picker || people) return;
    presenterPeopleAction()
      .then(setPeople)
      .catch(() => setError("Personen konnten nicht geladen werden."));
  }, [picker, people]);

  const candidates = useMemo(() => {
    if (data.viewing.role === "ADMIN" || !people) return [];
    const q = query.trim().toLowerCase();
    return people
      .filter((p) => p.role === data.viewing.role)
      .filter((p) => !q || `${p.firstName} ${p.lastName} ${p.className ?? ""}`.toLowerCase().includes(q))
      .slice(0, 40);
  }, [people, data.viewing.role, query]);

  const base = now ?? Date.now() + offset;
  const [firstName, ...rest] = data.viewing.name.split(" ");

  return (
    <div className="print:hidden" data-presenter>
      {/* Unsichtbare Zone am rechten Rand: Maus hin → Menü auf */}
      <div
        data-presenter-edge
        aria-hidden
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        className="fixed inset-y-0 right-0 z-[60] w-3.5"
      />
      {/* Sichtbarer Glas-Strich */}
      <button
        type="button"
        data-presenter-edge
        aria-label="Tools öffnen"
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onClick={() => (open ? close() : show())}
        className={cn(
          "group fixed right-0 top-1/2 z-[61] flex h-36 w-6 -translate-y-1/2 items-center justify-end pr-[5px] outline-none transition-opacity duration-300",
          open && "pointer-events-none opacity-0",
        )}
      >
        <span
          data-active={shifted || impersonating}
          className="presenter-handle block h-[88px] w-[5px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:h-[104px] group-hover:w-[6px] group-focus-visible:ring-2 group-focus-visible:ring-primary"
        />
      </button>

      {/* Menü */}
      <div
        ref={panel}
        role="dialog"
        aria-label="Tools"
        aria-hidden={!open}
        inert={!open}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        className={cn(
          "glass-thick presenter-panel fixed right-3 top-1/2 z-[62] flex max-h-[calc(100dvh-1.5rem)] w-[min(320px,calc(100vw-1.5rem))] origin-right flex-col overflow-hidden rounded-[26px]",
          "transition-[opacity,transform,filter] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
          open ? "-translate-y-1/2 opacity-100 blur-0" : "pointer-events-none -translate-y-1/2 translate-x-8 scale-[0.94] opacity-0 blur-[2px]",
        )}
      >
        <div className="overflow-y-auto overscroll-contain p-3">
          {/* Kopf */}
          <div className="flex items-center gap-2.5 px-1 pb-3 pt-0.5">
            <span className="flex size-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#5e5ce6] to-[#0a84ff] text-white shadow-[0_4px_12px_-4px_rgb(10_132_255/0.7)]">
              <MonitorPlay className="size-[17px]" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[0.9375rem] font-semibold tracking-[-0.01em]">Tools</p>
              <p className="text-[0.6875rem] text-muted-foreground">Nur für dich sichtbar · Alt + P</p>
            </div>
            <button
              type="button"
              title="Tools ausblenden (wieder einblenden unter Mein Profil)"
              onClick={() => run("hide", () => setPresenterAction(false))}
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
            >
              {busy === "hide" ? <Loader2 className="size-4 animate-spin" /> : <EyeOff className="size-4" />}
              <span className="sr-only">Ausblenden</span>
            </button>
          </div>

          {/* Ansicht */}
          <Section title="Ansicht">
            <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-foreground/[0.06] p-1">
              {VIEWS.map(({ role, label, icon: Icon }) => {
                const on = data.viewing.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => pickRole(role)}
                    aria-pressed={on}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-[10px] py-2 text-[0.6875rem] font-semibold transition-all duration-200",
                      on
                        ? "bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] dark:bg-foreground/[0.14]"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {busy === role ? (
                      <Loader2 className="size-[18px] animate-spin" />
                    ) : (
                      <Icon className={cn("size-[18px]", on && "text-primary")} strokeWidth={on ? 2.2 : 1.8} />
                    )}
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 rounded-[14px] bg-foreground/[0.035] p-1.5">
              <button
                type="button"
                disabled={!impersonating}
                onClick={() => setPicker((p) => !p)}
                className="flex w-full items-center gap-2.5 rounded-[10px] px-1.5 py-1 text-left transition-colors enabled:hover:bg-foreground/[0.05]"
              >
                <Avatar user={{ firstName: firstName ?? "", lastName: rest.join(" ") }} className="size-8 text-[0.6875rem]" />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[0.8125rem] font-medium">{impersonating ? data.viewing.name : `Du (${data.adminName})`}</span>
                  <span className="block truncate text-[0.6875rem] text-muted-foreground">
                    {data.viewing.role === "STUDENT"
                      ? `Schüler/in${data.viewing.className ? ` · ${data.viewing.className}` : ""}`
                      : data.viewing.role === "TEACHER"
                        ? "Lehrperson"
                        : "Administrator · eigene Ansicht"}
                  </span>
                </span>
                {impersonating && <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />}
              </button>

              {picker && impersonating && (
                <div className="mt-1.5 animate-fade-in">
                  <label className="flex items-center gap-2 rounded-[10px] bg-surface/70 px-2.5 py-1.5 ring-1 ring-foreground/[0.08] focus-within:ring-2 focus-within:ring-primary/60 dark:bg-foreground/[0.06]">
                    <Search className="size-3.5 text-muted-foreground" />
                    <input
                      autoFocus
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={data.viewing.role === "STUDENT" ? "Name oder Klasse …" : "Name …"}
                      className="w-full bg-transparent text-[0.8125rem] outline-none placeholder:text-muted-foreground"
                    />
                  </label>
                  <ul className="mt-1 max-h-44 overflow-y-auto overscroll-contain">
                    {candidates.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => viewAs(p.id, `p:${p.id}`)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-foreground/[0.06]",
                            p.id === data.viewing.id && "text-primary",
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">
                            {p.lastName} {p.firstName}
                          </span>
                          {busy === `p:${p.id}` ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            p.className && <span className="text-[0.6875rem] text-muted-foreground">{p.className}</span>
                          )}
                        </button>
                      </li>
                    ))}
                    {!candidates.length && (
                      <li className="px-2 py-2 text-[0.75rem] text-muted-foreground">{people ? "Niemand gefunden." : "Lädt …"}</li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          </Section>

          {/* Demo-Uhr */}
          <Section
            title="Demo-Uhr"
            aside={
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                  shifted ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                )}
              >
                <span className={cn("size-1.5 rounded-full", shifted ? "bg-amber-500" : "animate-pulse bg-emerald-500")} />
                {shifted ? describeOffset(offset) : "Echtzeit"}
              </span>
            }
          >
            <div className="relative overflow-hidden rounded-[16px] bg-gradient-to-br from-foreground/[0.045] to-foreground/[0.02] px-3.5 py-3 ring-1 ring-inset ring-foreground/[0.06]">
              <p className="text-[0.75rem] font-medium text-muted-foreground" suppressHydrationWarning>
                {now !== null ? fmtDay.format(base) : " "}
              </p>
              <p className="mt-0.5 flex items-baseline gap-1 font-display tabular-nums tracking-[-0.03em]" suppressHydrationWarning>
                <span className="text-[2.375rem] font-semibold leading-none">{now !== null ? fmtTime.format(base) : "--:--"}</span>
                <span className="text-[0.9375rem] font-medium text-muted-foreground">{now !== null ? fmtSec.format(base).padStart(2, "0") : ""}</span>
              </p>
              <Clock3 className="pointer-events-none absolute -right-3 -top-3 size-20 text-foreground/[0.04]" strokeWidth={1.5} />
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1">
              {[
                { key: "-d", label: "−1 Tag", ms: -DAY },
                { key: "+h", label: "+1 Std", ms: HOUR },
                { key: "+d", label: "+1 Tag", ms: DAY },
                { key: "+w", label: "+1 Wo", ms: 7 * DAY },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setClock(Date.now() + offset + s.ms, s.key)}
                  className="flex h-8 items-center justify-center rounded-[10px] bg-foreground/[0.06] text-[0.75rem] font-semibold tabular-nums transition-colors hover:bg-foreground/[0.1] active:scale-[0.97]"
                >
                  {busy === s.key ? <Loader2 className="size-3.5 animate-spin" /> : s.label}
                </button>
              ))}
            </div>

            {data.jumps.length > 0 && (
              <ul className="mt-2 space-y-0.5">
                {data.jumps.map((j) => {
                  const Icon = JUMP_ICONS[j.key];
                  return (
                    <li key={j.key}>
                      <button
                        type="button"
                        onClick={() => setClock(j.at, j.key)}
                        className="flex w-full items-center gap-2.5 rounded-[12px] px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.06]"
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-[8px]",
                            j.key === "live" ? "bg-red-500/10 text-red-600 dark:text-red-400" : "bg-primary/10 text-primary",
                          )}
                        >
                          {busy === j.key ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" strokeWidth={2.2} />}
                        </span>
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="block text-[0.8125rem] font-medium">{j.label}</span>
                          <span className="block truncate text-[0.6875rem] text-muted-foreground">{j.hint}</span>
                        </span>
                        <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">{fmtShort.format(j.at)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <form
              className="mt-2 flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                const [day, time] = custom.split("T");
                if (day && time) setClock(zonedToUtc(day, time.slice(0, 5)).getTime(), "custom");
              }}
            >
              <input
                type="datetime-local"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                aria-label="Datum und Uhrzeit"
                className="h-8 min-w-0 flex-1 rounded-[10px] bg-foreground/[0.06] px-2 text-[0.75rem] tabular-nums outline-none focus:ring-2 focus:ring-primary/60 [color-scheme:light] dark:[color-scheme:dark]"
              />
              <button
                type="submit"
                className="flex h-8 items-center rounded-[10px] bg-primary px-3 text-[0.75rem] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                {busy === "custom" ? <Loader2 className="size-3.5 animate-spin" /> : "Setzen"}
              </button>
            </form>

            {shifted && (
              <button
                type="button"
                onClick={() => setClock(null, "reset")}
                className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] text-[0.75rem] font-semibold text-primary transition-colors hover:bg-primary/10"
              >
                {busy === "reset" ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                Zurück zur Echtzeit
              </button>
            )}
          </Section>

          {/* Zuschauer: QR-Code für den Gastzugang */}
          <Section title="Zuschauer">
            <button
              type="button"
              onClick={() => {
                close();
                setQr(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-[12px] px-2 py-1.5 text-left transition-colors hover:bg-foreground/[0.06]"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-primary/10 text-primary">
                <QrCode className="size-3.5" strokeWidth={2.2} />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[0.8125rem] font-medium">QR-Code zum Ausprobieren</span>
                <span className="block truncate text-[0.6875rem] text-muted-foreground">Handy scannen, live testen, ohne Anmeldung</span>
              </span>
            </button>
          </Section>

          {error && <p className="mx-1 mt-2 rounded-[10px] bg-red-500/10 px-2.5 py-1.5 text-[0.75rem] text-red-700 dark:text-red-300">{error}</p>}
        </div>
      </div>
      {qr && <GuestQrOverlay onClose={() => setQr(false)} />}
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t border-foreground/[0.07] px-1 pb-1 pt-3 first-of-type:border-t-0">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
