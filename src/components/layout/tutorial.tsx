"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleHelp, MousePointerClick, Sparkles } from "lucide-react";
import type { Role } from "@/db/schema";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { finishTutorialAction } from "@/server/auth-actions";
import { AmbientBackground } from "./ambient-background";
import {
  ALL_STUDENTS,
  DEMO_MODULE_ID,
  DemoContent,
  DemoShell,
  FIRST_STUDENT,
  INITIAL_DEMO,
  type DemoState,
  type DemoUser,
} from "@/components/tour/demo-pages";

/**
 * Interaktive Einführung: ein Nachbau der App mit Beispieldaten, in der Schritt für Schritt
 * genau das Feld hervorgehoben wird, das man anklicken soll. Der Rest der Seite wird abgedunkelt
 * und ist gesperrt. Nichts davon wird gespeichert.
 *
 * Beim ersten Login ist sie Pflicht: Sie öffnet sich von selbst und lässt sich erst schließen,
 * wenn man sie bis zum letzten Schritt durchgeklickt hat (kein Überspringen, kein Kreuz, kein Esc).
 * Das wird am Benutzerkonto gespeichert (users.tutorial_done_at), gilt also auf allen Geräten.
 * Danach öffnet sie sich nur noch über das Fragezeichen in der Kopfzeile und ist frei schließbar.
 */

const OPEN_EVENT = "cftm:tutorial";
/** Schaltet das automatische Öffnen ganz ab (nur für automatische Tests, siehe playwright.config.ts). */
const OFF_KEY = "cftm_tutorial_off";

type Step = {
  /** data-tour-Name des hervorgehobenen Elements; ohne: Hinweis in der Mitte */
  target?: string;
  title: string;
  text: React.ReactNode;
  /** Klick-Schritt: geht weiter, sobald der Nachbau diesen Zustand erreicht */
  done?: (s: DemoState) => boolean;
  /** Info-Schritt: Knopf „Weiter“, optional mit Änderung am Nachbau */
  apply?: Partial<DemoState>;
};

const HELP = (
  <>
    Die Einführung findest du jederzeit wieder über das <CircleHelp className="inline size-4 align-[-3px]" /> oben in der Leiste.
  </>
);

const TRY = "Du klickst dabei selbst mit, an einem Beispiel. An deinen echten Daten wird nichts verändert.";

function studentSteps(): Step[] {
  return [
    {
      title: "Willkommen bei ChoiceFTM!",
      text: `Hier wählst du deine Wahlmodule und sammelst Stunden. In ein paar kurzen Schritten zeigen wir dir, wie alles funktioniert. ${TRY}`,
    },
    {
      target: "hours",
      title: "Deine Übersicht",
      text: "Das ist deine Startseite. Hier siehst du, wie viele Stunden du schon besucht hast und wie viele dir bis zum Jahresziel noch fehlen.",
    },
    { target: "nav-modules", title: "Module finden", text: "Alle Angebote findest du unter „Module wählen“. Klicke darauf.", done: (s) => s.page === "modules" },
    { target: "cat-SPORT", title: "Liste eingrenzen", text: "Mit den Kategorien siehst du nur, was dich interessiert. Klicke auf „Sport“.", done: (s) => s.category === "SPORT" },
    {
      target: `module-${DEMO_MODULE_ID}`,
      title: "Modul ansehen",
      text: "Klicke auf „Klettern & Bouldern“, um mehr über das Modul zu erfahren.",
      done: (s) => s.page === "detail",
    },
    {
      target: "detail-sessions",
      title: "Termine prüfen",
      text: "Hier stehen alle Termine. Wenn sich ein Modul mit einem überschneidet, das du schon hast, kannst du dich nicht anmelden. Das prüft ChoiceFTM automatisch.",
    },
    { target: "enroll", title: "Anmelden", text: "Passt alles? Dann klicke auf „Anmelden“. Die Anmeldung ist verbindlich: Du besuchst das Modul das ganze Semester.", done: (s) => s.enrolled },
    { target: "nav-dash", title: "Zurück zur Übersicht", text: "Klicke auf „Übersicht“.", done: (s) => s.page === "dash" },
    {
      target: "my-modules",
      title: "Du bist dabei",
      text: "Das Modul steht jetzt unter „Meine Module“, die Termine siehst du rechts daneben. Abmelden kann dich nur deine Lehrperson oder dein Klassenvorstand.",
    },
    { target: "nav-zert", title: "Zertifikate", text: "Unter „Zertifikate“ findest du alle deine Nachweise. Klicke darauf.", done: (s) => s.page === "zert" },
    { target: "cert-view", title: "Zertifikat ansehen", text: "Klicke beim Zertifikat auf „Ansehen“.", done: (s) => s.certOpen },
    {
      target: "cert-preview",
      title: "Dein Zertifikat",
      text: "Für jedes abgeschlossene Modul mit mindestens 80 % Anwesenheit bekommst du so ein Zertifikat als PDF. Eine Bestätigung über deine Stunden kannst du jederzeit herunterladen.",
      apply: { certOpen: false },
    },
    { title: "Alles klar!", text: <>Jetzt kennst du die wichtigsten Schritte. {HELP}</> },
  ];
}

function teacherSteps(): Step[] {
  return [
    {
      title: "Willkommen bei ChoiceFTM!",
      text: `Hier verwaltest du deine Wahlmodule und trägst die Anwesenheit ein. In ein paar kurzen Schritten zeigen wir dir, wie das geht. ${TRY}`,
    },
    { target: "live-card", title: "Termin läuft gerade", text: "Sobald einer deiner Termine beginnt, erscheint er ganz oben auf deiner Startseite, auch am Handy." },
    { target: "present-first", title: "Anwesenheit eintragen", text: "Felix ist da. Klicke bei ihm auf „Anwesend“.", done: (s) => s.attendance[FIRST_STUDENT] === "present" },
    {
      target: "all-present",
      title: "Alle auf einmal",
      text: "Sind alle da? Mit „Alle anwesend“ geht es schneller. Wer fehlt, setzt du danach einfach auf „Abwesend“.",
      done: (s) => ALL_STUDENTS.every((id) => s.attendance[id]),
    },
    { target: "save-attendance", title: "Speichern", text: "Klicke auf „Anwesenheit speichern“.", done: (s) => s.saved },
    { target: "overview", title: "Überblick", text: "Rechts siehst du die bisherige Anwesenheit jeder Person. Ab 80 % bekommt sie am Ende ein Zertifikat." },
    {
      target: "new-module",
      title: "Eigenes Modul anlegen",
      text: "Mit „Neues Modul“ legst du ein Modul mit allen Terminen an. Du kannst eine zweite Lehrperson dazunehmen und auch ganze Klassen eintragen.",
    },
    { title: "Alles klar!", text: <>Jetzt kennst du die wichtigsten Schritte. {HELP}</> },
  ];
}

function adminSteps(): Step[] {
  return [
    {
      title: "Willkommen bei ChoiceFTM!",
      text: `Als Administrator behältst du Schuljahre, Module und Personen im Blick. In ein paar kurzen Schritten zeigen wir dir, wo du was findest. ${TRY}`,
    },
    { target: "admin-classes", title: "Stunden je Klasse", text: "Auf der Übersicht siehst du sofort, in welchen Klassen Schüler zu wenig Stunden gebucht haben." },
    { target: "nav-modules", title: "Module", text: "Klicke auf „Module“.", done: (s) => s.page === "modules" },
    { target: "admin-modules", title: "Alle Module", text: "Hier stehen alle Module des Schuljahres mit ihrer Belegung. Du kannst neue anlegen oder die Liste als CSV herunterladen." },
    { target: "nav-people", title: "Personen", text: "Klicke auf „Personen“.", done: (s) => s.page === "people" },
    { target: "people", title: "Personen verwalten", text: "Hier suchst und legst du Lehrpersonen und Schüler an, änderst Klassen oder sperrst Konten." },
    { title: "Alles klar!", text: <>Jetzt kennst du die wichtigsten Stellen. {HELP}</> },
  ];
}

const STEPS: Record<Role, () => Step[]> = { STUDENT: studentSteps, TEACHER: teacherSteps, ADMIN: adminSteps };

/** Fragezeichen in der Kopfzeile: startet die Einführung erneut. */
export function HelpButton() {
  return (
    <Button variant="ghost" size="icon" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} aria-label="Kurze Einführung anzeigen" title="Hilfe">
      <CircleHelp />
    </Button>
  );
}

export function Tutorial({
  role,
  firstName,
  lastName,
  required,
}: {
  role: Role;
  firstName: string;
  lastName: string;
  /** Noch nie abgeschlossen: Pflicht-Einführung */
  required: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [forced, setForced] = useState(false);
  // Nach dem Abschluss nicht erneut erzwingen, auch wenn eine zwischengespeicherte Seite noch „required“ meldet.
  const finished = useRef(false);

  useEffect(() => {
    if (!required || finished.current) return;
    let off = false;
    try {
      off = localStorage.getItem(OFF_KEY) === "1";
    } catch {}
    if (off) return;
    setForced(true);
    setOpen(true);
  }, [required]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  const close = useCallback(() => setOpen(false), []);
  const finish = useCallback(() => {
    if (forced) {
      finished.current = true;
      setForced(false);
      void finishTutorialAction().catch(() => {});
    }
    setOpen(false);
  }, [forced]);

  if (!open) return null;
  return <DemoTour user={{ role, firstName, lastName }} forced={forced} onClose={close} onFinish={finish} />;
}

function DemoTour({ user, forced, onClose, onFinish }: { user: DemoUser; forced: boolean; onClose: () => void; onFinish: () => void }) {
  const router = useRouter();
  const [steps] = useState(() => STEPS[user.role]());
  const [i, setI] = useState(0);
  const [s, setS] = useState<DemoState>(INITIAL_DEMO);
  const set = useCallback((patch: Partial<DemoState>) => setS((prev) => ({ ...prev, ...patch })), []);
  const step = steps[Math.min(i, steps.length - 1)]!;
  const last = i === steps.length - 1;

  // Klick-Schritte gehen von selbst weiter, sobald der Zustand stimmt.
  useEffect(() => {
    if (step.done?.(s)) setI((n) => Math.min(n + 1, steps.length - 1));
  }, [s, step, steps.length]);

  // Seite dahinter nicht mitscrollen; Esc beendet (nicht bei der Pflicht-Einführung).
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !forced && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, forced]);

  const next = () => {
    if (step.apply) set(step.apply);
    setI((n) => Math.min(n + 1, steps.length - 1));
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain" data-testid="demo-tour">
      <AmbientBackground />
      <DemoShell user={user} s={s} set={set} onExit={forced ? undefined : onClose}>
        <DemoContent user={user} s={s} set={set} />
      </DemoShell>
      <Spotlight
        key={i}
        target={step.target}
        index={i}
        total={steps.length}
        title={step.title}
        text={step.text}
        clickStep={!!step.done}
        first={i === 0}
        last={last}
        onNext={next}
        onClose={forced ? undefined : onClose}
        onFinish={onFinish}
        finishAction={
          last && user.role === "STUDENT"
            ? {
                label: "Module wählen",
                run: () => {
                  onFinish();
                  router.push("/module");
                },
              }
            : undefined
        }
      />
    </div>
  );
}

// Spotlight ──────────────────────────────────────────────────────────────────

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 8;

/** Sucht das sichtbare Element mit data-tour=name (Kopfzeile oder Handy-Leiste) und verfolgt seine Position. */
function useTargetRect(name?: string) {
  const [rect, setRect] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    if (!name) {
      setRect(null);
      return;
    }
    let raf = 0;
    let scrolled = false;
    const tick = () => {
      const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (el) {
        if (!scrolled) {
          scrolled = true;
          const r = el.getBoundingClientRect();
          const pinned = el.closest("header, nav");
          if (!pinned && (r.top < 80 || r.bottom > window.innerHeight - 160)) el.scrollIntoView({ block: "center", behavior: "smooth" });
        }
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev && Math.abs(prev.top - r.top) < 0.5 && Math.abs(prev.left - r.left) < 0.5 && prev.width === r.width && prev.height === r.height
            ? prev
            : { top: r.top, left: r.left, width: r.width, height: r.height },
        );
      } else setRect(null);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [name]);
  return rect;
}

function Spotlight({
  target,
  index,
  total,
  title,
  text,
  clickStep,
  first,
  last,
  onNext,
  onClose,
  onFinish,
  finishAction,
}: {
  target?: string;
  index: number;
  total: number;
  title: string;
  text: React.ReactNode;
  clickStep: boolean;
  first: boolean;
  last: boolean;
  onNext: () => void;
  /** Fehlt bei der Pflicht-Einführung: dann gibt es kein Überspringen/Schließen. */
  onClose?: () => void;
  onFinish: () => void;
  finishAction?: { label: string; run: () => void };
}) {
  const rect = useTargetRect(target);
  const [nudge, setNudge] = useState(0);
  const bubble = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const found = rect !== null;

  useLayoutEffect(() => {
    const measure = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      if (bubble.current) setSize({ w: bubble.current.offsetWidth, h: bubble.current.offsetHeight });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [title, found]);

  useEffect(() => {
    bubble.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);

  const hole = rect && { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + 2 * PAD, height: rect.height + 2 * PAD };
  const waiting = !!target && !hole;

  // Position der Sprechblase: unter oder über dem Ziel, auf dem Handy am oberen bzw. unteren Rand.
  let pos: React.CSSProperties;
  const mobile = vp.w > 0 && vp.w < 640;
  if (!hole) pos = { inset: 0, margin: "auto", height: "fit-content" };
  else if (mobile) pos = hole.top + hole.height / 2 > vp.h / 2 ? { top: 12, left: 12, right: 12 } : { bottom: 12, left: 12, right: 12 };
  else {
    const w = size.w || 360;
    const h = size.h || 220;
    const left = Math.min(Math.max(hole.left + hole.width / 2 - w / 2, 12), vp.w - w - 12);
    const below = hole.top + hole.height + 14;
    const above = hole.top - h - 14;
    // Passt weder darunter noch darüber (sehr großes Ziel): unten rechts in die Ecke.
    pos = below + h < vp.h - 12 ? { top: below, left } : above > 12 ? { top: above, left } : { bottom: 16, right: 16 };
  }

  const blocker = "fixed";
  const block = () => setNudge((n) => n + 1);

  return (
    <div className="fixed inset-0 z-[70]" style={{ pointerEvents: "none" }}>
      {/* Abgedunkelter Rest der Seite: fängt Klicks ab, nur das Loch bleibt bedienbar. */}
      {hole ? (
        <>
          <div className={blocker} style={{ top: 0, left: 0, right: 0, height: Math.max(hole.top, 0), pointerEvents: "auto" }} onClick={block} />
          <div className={blocker} style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0, pointerEvents: "auto" }} onClick={block} />
          <div className={blocker} style={{ top: hole.top, left: 0, width: Math.max(hole.left, 0), height: hole.height, pointerEvents: "auto" }} onClick={block} />
          <div
            className={blocker}
            style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height, pointerEvents: "auto" }}
            onClick={block}
          />
          {/* Rahmen ums Ziel; sein riesiger Schatten dunkelt alles andere ab (mit runden Ecken). */}
          <div
            aria-hidden
            className="fixed rounded-[16px] border-[2.5px] border-primary shadow-[0_0_0_200vmax_rgb(0_0_0/0.55)] transition-[top,left,width,height] duration-200"
            style={{ ...hole, pointerEvents: clickStep ? "none" : "auto" }}
            onClick={clickStep ? undefined : block}
          >
            {clickStep && <span className="tour-pulse absolute inset-[-2.5px] rounded-[16px]" />}
          </div>
        </>
      ) : (
        <div className="fixed inset-0 bg-black/55" style={{ pointerEvents: "auto" }} onClick={waiting ? undefined : block} />
      )}

      <div
        ref={bubble}
        key={nudge}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        data-testid="tour-bubble"
        className={cn(
          "glass-thick fixed rounded-[22px] p-5 shadow-float",
          hole ? "sm:w-[22.5rem]" : "w-[min(26rem,calc(100vw-24px))]",
          nudge > 0 ? "tour-nudge" : "animate-fade-in",
        )}
        style={{ ...pos, pointerEvents: "auto", visibility: waiting ? "hidden" : "visible" }}
      >
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          {first ? <Sparkles className="size-4 text-primary" aria-hidden /> : null}
          <span>
            Schritt {index + 1} von {total}
          </span>
          <span className="ml-auto flex gap-1" aria-hidden>
            {Array.from({ length: total }, (_, n) => (
              <span key={n} className={cn("h-1 rounded-full", n === index ? "w-3 bg-primary" : n < index ? "w-1 bg-primary/50" : "w-1 bg-foreground/20")} />
            ))}
          </span>
        </div>
        <h2 id="tour-title" className="mt-2 text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <div className="mt-1 text-[0.9375rem] leading-relaxed text-muted-foreground">{text}</div>
        {clickStep && (
          <p className="mt-3 flex items-center gap-2 text-sm font-medium text-primary">
            <MousePointerClick className="size-4" aria-hidden /> Klicke auf das markierte Feld
          </p>
        )}
        <div className="mt-4 flex items-center gap-2">
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              {first ? "Überspringen" : "Schließen"}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            {last && finishAction && (
              <Button size="sm" onClick={finishAction.run}>
                {finishAction.label}
              </Button>
            )}
            {last && !finishAction && (
              <Button size="sm" onClick={onFinish} data-autofocus>
                Fertig
              </Button>
            )}
            {!last && !clickStep && (
              <Button size="sm" onClick={onNext} data-autofocus>
                {first ? "Los geht’s" : "Weiter"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
