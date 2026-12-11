"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  CalendarCheck,
  CircleHelp,
  ClipboardCheck,
  Gauge,
  LayoutGrid,
  ListChecks,
  MousePointerClick,
  PartyPopper,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/db/schema";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Kurze Einführung beim ersten Login, je Rolle eigene Schritte.
 * Ob sie schon gesehen wurde, merkt sich der Browser (localStorage, je Benutzer).
 * Über das Fragezeichen in der Kopfzeile lässt sie sich jederzeit wieder öffnen.
 */

const OPEN_EVENT = "cftm:tutorial";
const storageKey = (email: string) => `cftm_tutorial_v1:${email.toLowerCase()}`;
/** Schaltet das automatische Öffnen ganz ab (nur für automatische Tests, siehe playwright.config.ts). */
const OFF_KEY = "cftm_tutorial_off";

type Step = { icon: LucideIcon; title: string; text: React.ReactNode; demo?: React.ReactNode; link?: { href: string; label: string } };

/** Kleine Vorschau eines Bedienelements, damit man weiß, wonach man suchen muss. */
function Demo({ children }: { children: React.ReactNode }) {
  return <div className="mt-4 rounded-[16px] border border-foreground/[0.08] bg-foreground/[0.03] p-3 text-left text-sm">{children}</div>;
}

function Pill({ children, primary }: { children: React.ReactNode; primary?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium",
        primary ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-foreground",
      )}
    >
      {children}
    </span>
  );
}

const STUDENT: Step[] = [
  {
    icon: Sparkles,
    title: "Willkommen bei ChoiceFTM",
    text: "Hier wählst du deine Wahlmodule, siehst deine Termine und sammelst Stunden. In einer Minute zeigen wir dir, wie es geht.",
  },
  {
    icon: Gauge,
    title: "Deine Übersicht",
    text: "Auf der Übersicht siehst du, wie viele Stunden du schon hast, wie viele noch fehlen, deine Module und die nächsten Termine.",
    demo: (
      <Demo>
        <p className="text-xs text-muted-foreground">Deine Stunden im Schuljahr</p>
        <p className="mt-0.5 font-semibold">
          42 h <span className="font-normal text-muted-foreground">von 175 h</span>
        </p>
        <div className="mt-2 h-1.5 rounded-full bg-foreground/[0.08]">
          <div className="h-full w-1/4 rounded-full bg-primary" />
        </div>
      </Demo>
    ),
  },
  {
    icon: Search,
    title: "Modul finden",
    text: (
      <>
        Öffne den Reiter <strong>Module wählen</strong>. Mit der Suche und den Filtern (Kategorie, Lehrkraft, Datum, Dauer) findest du schnell
        ein passendes Modul. Ein Klick auf den Titel zeigt alle Details und Termine.
      </>
    ),
    demo: (
      <Demo>
        <div className="flex flex-wrap gap-1.5">
          <Pill>
            <Search className="size-3" /> Suchen …
          </Pill>
          <Pill primary>Sport</Pill>
          <Pill>Technik</Pill>
          <Pill>Nachhilfe</Pill>
        </div>
      </Demo>
    ),
    link: { href: "/module", label: "Zu „Module wählen“" },
  },
  {
    icon: MousePointerClick,
    title: "Anmelden",
    text: (
      <>
        Gefällt dir ein Modul, klicke auf <strong>Anmelden</strong>. Fertig! Das Modul erscheint sofort auf deiner Übersicht. Falls statt des
        Knopfs ein Hinweis steht (z. B. „voll“ oder „Zeitüberschneidung“), geht die Anmeldung gerade nicht.
      </>
    ),
    demo: (
      <Demo>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">Robotik-Werkstatt</p>
            <p className="text-xs text-muted-foreground">Mi 14:00 · 12 / 20 Plätze</p>
          </div>
          <Pill primary>Anmelden</Pill>
        </div>
      </Demo>
    ),
  },
  {
    icon: CalendarCheck,
    title: "Gut zu wissen",
    text: "Jedes Wahlmodul dauert mindestens ein Semester, danach kannst du neu wählen. Abmelden geht über denselben Knopf, solange die Anmeldung offen ist. Deine Anwesenheit trägt die Lehrperson ein.",
  },
  {
    icon: Award,
    title: "Zertifikate & Bestätigungen",
    text: "Unter „Zertifikate & Kurzbestätigung“ lädst du Zertifikate und Stundenbestätigungen als PDF herunter.",
  },
  {
    icon: PartyPopper,
    title: "Los geht’s!",
    text: (
      <>
        Diese Erklärung findest du jederzeit wieder über das <CircleHelp className="inline size-4 align-[-3px]" /> oben in der Leiste.
      </>
    ),
    link: { href: "/module", label: "Jetzt Module wählen" },
  },
];

const TEACHER: Step[] = [
  {
    icon: Sparkles,
    title: "Willkommen bei ChoiceFTM",
    text: "Hier verwaltest du deine Wahlmodule, Termine, Teilnehmer und die Anwesenheit. Ein kurzer Überblick:",
  },
  {
    icon: Plus,
    title: "Modul anlegen",
    text: (
      <>
        Über <strong>Neues Modul</strong> legst du ein Modul mit Beschreibung, Ort, Plätzen und Terminen an. Du bist dann die verantwortliche
        Lehrperson und kannst eine zweite Lehrperson hinzufügen.
      </>
    ),
    demo: (
      <Demo>
        <Pill primary>
          <Plus className="size-3" /> Neues Modul
        </Pill>
      </Demo>
    ),
  },
  {
    icon: Users,
    title: "Teilnehmer",
    text: "Schüler melden sich selbst an. Auf der Modulseite siehst du alle Teilnehmer und kannst einzelne Schüler oder eine ganze Klasse eintragen.",
  },
  {
    icon: ClipboardCheck,
    title: "Anwesenheit eintragen",
    text: "Läuft gerade ein Termin von dir, erscheint oben ein blauer Hinweis. Auf „Meine Module“ hakst du ab, wer da ist. Offene Einträge siehst du unter „Anwesenheit eintragen“.",
  },
  {
    icon: PartyPopper,
    title: "Los geht’s!",
    text: (
      <>
        Diese Erklärung findest du jederzeit wieder über das <CircleHelp className="inline size-4 align-[-3px]" /> oben in der Leiste.
      </>
    ),
  },
];

const ADMIN: Step[] = [
  {
    icon: Sparkles,
    title: "Willkommen bei ChoiceFTM",
    text: "Als Administrator behältst du Schuljahre, Module und Personen im Blick. Ein kurzer Überblick:",
  },
  {
    icon: Gauge,
    title: "Übersicht",
    text: "Hier siehst du das aktive Schuljahr, Schüler mit zu wenig Stunden (nach Klassen gruppiert) und lädst CSV-Exporte herunter.",
  },
  {
    icon: LayoutGrid,
    title: "Module",
    text: "Alle Module des Schuljahres mit Belegung. Du kannst Module anlegen, bearbeiten und Schüler oder ganze Klassen eintragen.",
  },
  {
    icon: ListChecks,
    title: "Personen",
    text: "Lehrpersonen und Schüler verwalten, Rollen und Klassen ändern oder Konten sperren.",
  },
  {
    icon: PartyPopper,
    title: "Los geht’s!",
    text: (
      <>
        Diese Erklärung findest du jederzeit wieder über das <CircleHelp className="inline size-4 align-[-3px]" /> oben in der Leiste.
      </>
    ),
  },
];

const STEPS: Record<Role, Step[]> = { STUDENT, TEACHER, ADMIN };

/** Fragezeichen in der Kopfzeile: öffnet die Einführung erneut. */
export function HelpButton() {
  return (
    <Button variant="ghost" size="icon" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} aria-label="Kurze Einführung anzeigen" title="Hilfe">
      <CircleHelp />
    </Button>
  );
}

export function Tutorial({ role, email }: { role: Role; email: string }) {
  const steps = STEPS[role];
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);

  const show = useCallback(() => {
    setI(0);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(storageKey(email), String(Date.now()));
    } catch {}
  }, [email]);

  // Erster Login: automatisch öffnen. Danach nur noch über das Fragezeichen.
  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(storageKey(email)) !== null || localStorage.getItem(OFF_KEY) === "1";
    } catch {}
    if (!seen) show();
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, [email, show]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, steps.length - 1));
      else if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, steps.length]);

  if (!open) return null;
  const step = steps[Math.min(i, steps.length - 1)]!;
  const last = i === steps.length - 1;
  const Icon = step.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px] animate-fade-in" onClick={close} aria-hidden />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
        tabIndex={-1}
        className="glass-thick relative w-full max-w-md rounded-[28px] p-6 shadow-float outline-none animate-fade-in sm:p-7"
        data-testid="tutorial"
      >
        <button
          type="button"
          onClick={close}
          className="absolute right-3 top-3 rounded-full p-2 text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          aria-label="Einführung schließen"
        >
          <X className="size-4" />
        </button>

        <div key={i} className="animate-fade-in">
          <div className="flex size-12 items-center justify-center rounded-[14px] bg-primary/10 text-primary">
            <Icon className="size-6" aria-hidden />
          </div>
          <p className="mt-4 text-xs font-medium text-muted-foreground">
            Schritt {i + 1} von {steps.length}
          </p>
          <h2 id="tutorial-title" className="mt-1 text-xl font-semibold tracking-tight">
            {step.title}
          </h2>
          <div className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{step.text}</div>
          {step.demo}
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden>
          {steps.map((_, n) => (
            <button
              key={n}
              type="button"
              tabIndex={-1}
              onClick={() => setI(n)}
              className={cn("h-1.5 rounded-full transition-all", n === i ? "w-5 bg-primary" : "w-1.5 bg-foreground/20 hover:bg-foreground/40")}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center gap-2">
          {i === 0 ? (
            <Button variant="ghost" onClick={close}>
              Überspringen
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setI(i - 1)}>
              Zurück
            </Button>
          )}
          <div className="ml-auto flex items-center gap-2">
            {step.link && !last && (
              <Link href={step.link.href} onClick={close} className="hidden text-sm font-medium text-primary hover:underline sm:inline">
                {step.link.label}
              </Link>
            )}
            {last ? (
              step.link ? (
                <Link href={step.link.href} onClick={close} className={buttonVariants()}>
                  {step.link.label}
                </Link>
              ) : (
                <Button onClick={close}>Fertig</Button>
              )
            ) : (
              <Button onClick={() => setI(i + 1)}>Weiter</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
