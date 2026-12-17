"use client";

import {
  Award,
  CalendarDays,
  CircleHelp,
  ClipboardCheck,
  Download,
  Eye,
  FileCheck2,
  FileText,
  House,
  LayoutGrid,
  Moon,
  Plus,
  Radio,
  Search,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/db/schema";
import { CATEGORY_LABELS, type Category } from "@/lib/categories";
import { NAVIGATION } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

/**
 * Nachbau der wichtigsten Seiten mit erfundenen Beispieldaten für die interaktive Einführung.
 * Alles passiert nur im Browser: es wird nichts gespeichert und nichts an den Server geschickt.
 */

export type DemoPage = "dash" | "modules" | "detail" | "zert" | "people";

export type DemoState = {
  page: DemoPage;
  category: Category | null;
  query: string;
  enrolled: boolean;
  certOpen: boolean;
  certSeen: boolean;
  attendance: Record<string, "present" | "absent">;
  saved: boolean;
};

export const INITIAL_DEMO: DemoState = {
  page: "dash",
  category: null,
  query: "",
  enrolled: false,
  certOpen: false,
  certSeen: false,
  attendance: {},
  saved: false,
};

export type DemoUser = { firstName: string; lastName: string; role: Role };
type PageProps = { s: DemoState; set: (patch: Partial<DemoState>) => void; user: DemoUser };

const PAGE_OF: Record<string, DemoPage> = { "/dashboard": "dash", "/module": "modules", "/zertifikate": "zert", "/benutzer": "people" };
const ICONS: Record<DemoPage, LucideIcon> = { dash: House, modules: LayoutGrid, detail: LayoutGrid, zert: Award, people: Users };

// Beispieldaten ──────────────────────────────────────────────────────────────

export const DEMO_MODULE_ID = "klettern";

type DemoModule = {
  id: string;
  nr: number;
  title: string;
  category: Category;
  teacher: string;
  place: string;
  period: string;
  hours: number;
  sessions: number;
  enrolled: number;
  max: number;
  mine?: boolean;
  clash?: string;
};

const MODULES: DemoModule[] = [
  { id: "fussball", nr: 1, title: "Fußball-AG", category: "SPORT", teacher: "Thomas Lehrer", place: "Turnhalle", period: "16.10. – 10.04.", hours: 41, sessions: 27, enrolled: 14, max: 22, mine: true },
  { id: DEMO_MODULE_ID, nr: 2, title: "Klettern & Bouldern", category: "SPORT", teacher: "Martin Wolf", place: "Kletterhalle", period: "13.01. – 23.06.", hours: 24, sessions: 12, enrolled: 9, max: 16 },
  { id: "robotik", nr: 3, title: "Robotik und Programmieren", category: "TECHNIK", teacher: "Thomas Lehrer", place: "Informatikraum", period: "18.12. – 09.06.", hours: 38, sessions: 25, enrolled: 4, max: 12 },
  { id: "theater", nr: 4, title: "Schultheater", category: "KREATIV", teacher: "Katharina Berger", place: "Aula", period: "11.11. – 10.05.", hours: 52, sessions: 26, enrolled: 18, max: 18 },
  { id: "volleyball", nr: 5, title: "Volleyball", category: "SPORT", teacher: "Lisa Huber", place: "Turnhalle", period: "17.10. – 11.04.", hours: 30, sessions: 20, enrolled: 11, max: 16, clash: "Fußball-AG" },
  { id: "mathe", nr: 6, title: "Nachhilfe Mathematik", category: "NACHHILFE", teacher: "Sabine Winkler", place: "R105", period: "19.10. – 05.03.", hours: 17, sessions: 20, enrolled: 6, max: 12 },
  { id: "englisch", nr: 7, title: "English Debating Club", category: "SPRACHEN", teacher: "Sabine Winkler", place: "R107", period: "14.01. – 16.06.", hours: 20, sessions: 16, enrolled: 7, max: 15 },
  { id: "erstehilfe", nr: 8, title: "Erste-Hilfe-Kurs (16 h)", category: "GESUNDHEIT", teacher: "Rotes Kreuz", place: "Rotkreuz-Haus", period: "19.03. – 25.06.", hours: 16, sessions: 8, enrolled: 5, max: 16 },
];

const STUDENTS = [
  { id: "s1", name: "Hofer, Felix", cls: "3a", quota: 88 },
  { id: "s2", name: "Müller, Elias", cls: "3a", quota: 50 },
  { id: "s3", name: "Steiner, Hannah", cls: "3a", quota: 88 },
  { id: "s4", name: "Wagner, Anna", cls: "3b", quota: 94 },
  { id: "s5", name: "Bauer, Emma", cls: "3b", quota: 81 },
  { id: "s6", name: "Gruber, Jonas", cls: "4a", quota: 75 },
];
export const FIRST_STUDENT = STUDENTS[0]!.id;
export const ALL_STUDENTS = STUDENTS.map((s) => s.id);

const quotaTone = (q: number): "success" | "warning" | "danger" => (q >= 80 ? "success" : q >= 70 ? "warning" : "danger");

// Rahmen ─────────────────────────────────────────────────────────────────────

function PageTitle({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="type-display text-[1.75rem] sm:text-[2.125rem]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Kopfzeile und Handy-Leiste wie in der echten App, mit Hinweis „Einführung“. */
export function DemoShell({ user, s, set, onExit, children }: PageProps & { onExit?: () => void; children: React.ReactNode }) {
  // Nur Reiter, die die Einführung nachbildet.
  const items = NAVIGATION[user.role].filter((i) => PAGE_OF[i.href]);
  const active = s.page === "detail" ? "modules" : s.page;
  const tabs = items.length > 1;
  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`;
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 pt-3">
        <div className="mx-auto max-w-[90rem] px-3 sm:px-6 lg:px-8">
          <div className="glass-chrome flex h-14 items-center gap-4 rounded-full pl-4 pr-2 shadow-card">
            <Logo />
            {tabs && (
              <ul className="ml-2 hidden gap-0.5 rounded-full bg-foreground/[0.06] p-1 sm:flex">
                {items.map((item) => {
                  const page = PAGE_OF[item.href]!;
                  return (
                    <li key={item.href}>
                      <button
                        type="button"
                        data-tour={`nav-${page}`}
                        onClick={() => set({ page })}
                        className={cn(
                          "block rounded-full px-4 py-1.5 text-[0.8125rem] font-medium transition-colors",
                          active === page
                            ? "bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-foreground/[0.14]"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="ml-auto flex items-center gap-1">
              <Badge tone="primary" className="mr-1">
                Einführung
              </Badge>
              <span className="hidden size-10 items-center justify-center text-muted-foreground sm:flex">
                <CircleHelp className="size-4" />
              </span>
              <span className="hidden size-10 items-center justify-center text-muted-foreground sm:flex">
                <Moon className="size-4" />
              </span>
              {/* Ohne onExit (Pflicht-Einführung beim ersten Login) gibt es kein Schließen-Kreuz. */}
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  aria-label="Einführung schließen"
                  className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/[0.06]"
                >
                  <X className="size-4" />
                </button>
              )}
              <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{initials}</span>
            </div>
          </div>
        </div>
      </header>
      <main className={cn("mx-auto w-full max-w-[90rem] px-3 py-6 sm:px-6 sm:py-8 lg:px-8", tabs && "pb-28 sm:pb-8")}>{children}</main>
      {tabs && (
        <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),12px)] sm:hidden">
          <ul className="glass-chrome pointer-events-auto flex w-full max-w-[420px] items-center gap-1 rounded-full p-1.5 shadow-float">
            {items.map((item) => {
              const page = PAGE_OF[item.href]!;
              const Icon = ICONS[page];
              const on = active === page;
              return (
                <li key={item.href} className="flex-1">
                  <button
                    type="button"
                    data-tour={`nav-${page}`}
                    onClick={() => set({ page })}
                    className={cn(
                      "flex w-full flex-col items-center gap-0.5 rounded-full py-1.5 text-[0.6875rem] font-semibold transition-colors",
                      on ? "bg-foreground/[0.08] text-primary" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.8} aria-hidden />
                    {item.short ?? item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

export function DemoContent(props: PageProps) {
  const { user, s } = props;
  if (user.role === "TEACHER") return <TeacherDashboard {...props} />;
  if (user.role === "ADMIN") {
    if (s.page === "modules") return <AdminModules />;
    if (s.page === "people") return <AdminPeople />;
    return <AdminDashboard {...props} />;
  }
  if (s.page === "modules") return <StudentModules {...props} />;
  if (s.page === "detail") return <ModuleDetail {...props} />;
  if (s.page === "zert") return <Certificates {...props} />;
  return <StudentDashboard {...props} />;
}

// Schüler ────────────────────────────────────────────────────────────────────

function StudentDashboard({ s, user }: PageProps) {
  const mine = MODULES.filter((m) => m.mine || (s.enrolled && m.id === DEMO_MODULE_ID));
  const booked = mine.reduce((sum, m) => sum + m.hours, 0);
  return (
    <>
      <p className="type-eyebrow text-muted-foreground">Schuljahr 2026/27</p>
      <h1 className="type-display mb-6 mt-1 text-[1.75rem] sm:text-[2.125rem]">Hallo {user.firstName}</h1>
      <Alert tone="info" className="mb-6">
        Du hast Module für {booked} h gebucht. Bis zum Jahresziel von 175 h fehlen dir noch {175 - booked} h.
      </Alert>
      <Card className="mb-6" data-tour="hours">
        <CardContent className="pt-5 sm:pt-6">
          <p className="text-sm text-muted-foreground">Besuchte Stunden im Schuljahr</p>
          <p className="tabular mt-1 text-3xl font-semibold">
            14 h <span className="text-lg font-normal text-muted-foreground">von 175 h</span>
          </p>
          <Progress value={8} className="mt-4" />
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>
              Gebucht: <strong className="text-foreground">{booked} h</strong>
            </span>
            <span className="flex items-center gap-2">
              Anwesenheitsquote:{" "}
              <Badge tone="success" dot>
                86 %
              </Badge>
            </span>
          </div>
        </CardContent>
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Card data-tour="my-modules">
          <CardHeader>
            <CardTitle>Meine Module</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
            {mine.map((m) => (
              <li key={m.id} className={cn("flex items-center justify-between gap-3 px-5 py-3 sm:px-6", m.id === DEMO_MODULE_ID && "bg-primary/[0.06] animate-fade-in")}>
                <div>
                  <p className="font-medium">
                    {m.title} {m.id === DEMO_MODULE_ID && <Badge tone="primary">neu</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {m.id === DEMO_MODULE_ID ? "2. Semester · startet am 13.01." : `1. Semester · 9 h besucht von ${m.hours} h`}
                  </p>
                </div>
                {m.id !== DEMO_MODULE_ID && (
                  <Badge tone="success" dot>
                    86 % anwesend
                  </Badge>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Nächste Termine</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06] text-sm">
            {[
              ["Fr., 18.12.", "14:00–15:30", "Fußball-AG", "Turnhalle"],
              ["Fr., 08.01.", "14:00–15:30", "Fußball-AG", "Turnhalle"],
              ...(s.enrolled ? [["Mi., 13.01.", "14:00–16:00", "Klettern & Bouldern", "Kletterhalle"]] : []),
            ].map(([d, t, title, place]) => (
              <li key={d! + title} className="grid grid-cols-[6.5rem_1fr] gap-3 px-5 py-3 sm:px-6">
                <div>
                  <p className="font-medium">{d}</p>
                  <p className="text-xs text-muted-foreground">{t}</p>
                </div>
                <div>
                  <p>{title}</p>
                  <p className="text-xs text-muted-foreground">{place}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function StudentModules({ s, set }: PageProps) {
  const q = s.query.trim().toLowerCase();
  const visible = MODULES.filter(
    (m) => (!s.category || m.category === s.category) && (!q || `${m.title} ${m.teacher} ${m.place}`.toLowerCase().includes(q)),
  );
  const chips: (Category | null)[] = [null, "NACHHILFE", "GESUNDHEIT", "SPORT", "KREATIV", "TECHNIK", "SPRACHEN"];
  return (
    <>
      <PageTitle title="Module wählen" description="Schuljahr 2026/27 · gerade 1. Semester" />
      <Card className="mb-6 p-4 sm:p-5">
        <label className="flex h-11 items-center gap-2 rounded-[14px] bg-foreground/[0.05] px-3.5 text-sm">
          <Search className="size-4 text-muted-foreground" aria-hidden />
          <input
            value={s.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="Suchen: Modul, Stichwort, Ort, Lehrperson"
            className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div className="mt-3 flex flex-wrap gap-2" data-tour="categories">
          {chips.map((c) => (
            <button
              key={c ?? "alle"}
              type="button"
              data-tour={c ? `cat-${c}` : "cat-all"}
              onClick={() => set({ category: c })}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm transition-colors",
                s.category === c ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground",
              )}
            >
              {c ? CATEGORY_LABELS[c] : "Alle"}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{visible.length} Module</p>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            1. Semester <Badge tone="primary">aktuell</Badge>
          </CardTitle>
        </CardHeader>
        <Table>
          <THead>
            <tr>
              <TH>Modul</TH>
              <TH className="hidden md:table-cell">Zeitraum</TH>
              <TH className="hidden sm:table-cell">Umfang</TH>
              <TH>Plätze</TH>
              <TH />
            </tr>
          </THead>
          <TBody>
            {visible.map((m) => {
              const mine = m.mine || (s.enrolled && m.id === DEMO_MODULE_ID);
              const full = m.enrolled >= m.max;
              return (
                <TR key={m.id}>
                  <TD>
                    <button
                      type="button"
                      data-tour={`module-${m.id}`}
                      onClick={() => m.id === DEMO_MODULE_ID && set({ page: "detail" })}
                      className={cn("text-left font-medium", m.id === DEMO_MODULE_ID && "text-primary hover:underline")}
                    >
                      {m.title}
                    </button>{" "}
                    {mine && <Badge tone="success">angemeldet</Badge>} <Badge>{CATEGORY_LABELS[m.category]}</Badge>
                    <p className="text-xs text-muted-foreground">
                      {m.teacher} · {m.place}
                    </p>
                  </TD>
                  <TD className="hidden md:table-cell">{m.period}</TD>
                  <TD className="hidden sm:table-cell">
                    {m.hours} h <span className="text-xs text-muted-foreground">· {m.sessions} Termine</span>
                  </TD>
                  <TD className="tabular">
                    {m.enrolled + (s.enrolled && m.id === DEMO_MODULE_ID ? 1 : 0)} / {m.max}{" "}
                    {full && (
                      <Badge tone="danger" className="ml-1">
                        voll
                      </Badge>
                    )}
                  </TD>
                  <TD>
                    {mine ? null : m.clash ? (
                      <span className="flex flex-col items-start gap-1">
                        <Badge tone="warning">Zeitüberschneidung</Badge>
                        <span className="text-xs text-muted-foreground">mit „{m.clash}“</span>
                      </span>
                    ) : (
                      <Button size="sm" disabled={full} tabIndex={-1} className="pointer-events-none">
                        Anmelden
                      </Button>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </Card>
    </>
  );
}

function ModuleDetail({ s, set }: PageProps) {
  const m = MODULES.find((x) => x.id === DEMO_MODULE_ID)!;
  return (
    <>
      <PageTitle
        title={m.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Nr. {m.nr} · <Badge>{CATEGORY_LABELS[m.category]}</Badge> 
          </span>
        }
        actions={
          s.enrolled ? (
            <Badge data-tour="enroll" tone="success">Verbindlich angemeldet</Badge>
          ) : (
            <span className="flex flex-col items-start gap-1">
              <Button data-tour="enroll" onClick={() => set({ enrolled: true })}>
                Anmelden
              </Button>
              <span className="text-xs text-muted-foreground">Verbindlich für das ganze Semester</span>
            </span>
          )
        }
      />
      {s.enrolled && (
        <Alert tone="success" className="mb-6">
          Du bist verbindlich angemeldet und besuchst das Modul das ganze Semester.
        </Alert>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Card data-tour="detail-sessions">
          <CardHeader>
            <CardTitle>Termine</CardTitle>
            <CardDescription>Jeden Mittwoch, 14:00–16:00 · {m.place}</CardDescription>
          </CardHeader>
          <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06] text-sm">
            {["Mi., 13.01.", "Mi., 20.01.", "Mi., 27.01.", "Mi., 03.02."].map((d) => (
              <li key={d} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
                <span className="font-medium">{d}</span>
                <span className="text-muted-foreground">14:00–16:00 · 2 h</span>
              </li>
            ))}
            <li className="px-5 py-3 text-muted-foreground sm:px-6">… und 8 weitere Termine</li>
          </ul>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Eckdaten</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
              {[
                ["Lehrperson", m.teacher],
                ["Ort", m.place],
                ["Zeitraum", m.period],
                ["Umfang", `${m.hours} h · ${m.sessions} Termine`],
                ["Plätze", `${m.enrolled + (s.enrolled ? 1 : 0)} / ${m.max}`],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-muted-foreground">
              Bouldern und Seilklettern für Einsteiger. Ausrüstung wird gestellt, bitte Sportkleidung mitbringen.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Certificates({ s, set, user }: PageProps) {
  const rows = [
    { icon: Award, title: "Zertifikat: Erste-Hilfe-Kurs (16 h)", badge: "Zertifikat", tone: "success" as const, info: "27.04. – 01.08. · 16 h · Anwesenheit 94 %", cert: true },
    { icon: FileCheck2, title: "Teilnahmebestätigung: Fußball-AG", badge: "Kurzbestätigung", tone: "primary" as const, info: "Läuft noch · 9 h besucht" },
    { icon: FileText, title: "Stundenbestätigung Schuljahr", badge: "Kurzbestätigung", tone: "neutral" as const, info: "14 h von 175 h in 2 Modulen" },
  ];
  return (
    <>
      <PageTitle title="Zertifikate & Kurzbestätigung" description="Deine Nachweise als PDF, immer aktuell aus deiner Anwesenheit erstellt." />
      <Alert tone="info" className="mb-6">
        <strong>Zertifikat</strong> gibt es für jedes abgeschlossene Modul mit mindestens 80 % Anwesenheit. <strong>Kurzbestätigungen</strong>{" "}
        bestätigen deine Stunden, auch während ein Modul noch läuft.
      </Alert>
      <Card>
        <CardHeader>
          <CardTitle>Schuljahr 2026/27</CardTitle>
          <CardDescription>30 h von 175 h besucht</CardDescription>
        </CardHeader>
        <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          {rows.map((r) => (
            <li key={r.title} className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
              <span className="flex size-10 items-center justify-center rounded-[12px] bg-foreground/[0.05] text-primary">
                <r.icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {r.title} <Badge tone={r.tone}>{r.badge}</Badge>
                </p>
                <p className="text-xs text-muted-foreground">PDF · {r.info}</p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  data-tour={r.cert ? "cert-view" : undefined}
                  onClick={() => r.cert && set({ certOpen: true, certSeen: true })}
                >
                  <Eye /> Ansehen
                </Button>
                <Button size="sm" variant="secondary" tabIndex={-1} className="pointer-events-none">
                  <Download /> PDF
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {s.certOpen && <CertificatePreview name={`${user.firstName} ${user.lastName}`} onClose={() => set({ certOpen: false })} />}
    </>
  );
}

/** Zertifikat so, wie es als PDF aussieht (gleicher Aufbau wie src/lib/certificate-pdf.ts). */
function CertificatePreview({ name, onClose }: { name: string; onClose: () => void }) {
  const muted = "text-[#6b7280]";
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div data-tour="cert-preview" className="relative w-full max-w-[17rem] animate-fade-in sm:max-w-[24rem]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Vorschau schließen"
          className="absolute -right-2 -top-2 z-10 flex size-8 items-center justify-center rounded-full bg-surface text-foreground shadow-float"
        >
          <X className="size-4" />
        </button>
        <div className="aspect-[1/1.414] w-full rounded-sm bg-white p-[3%] font-[Helvetica,Arial,sans-serif] text-[#1f2430] shadow-float">
          <div className="flex h-full flex-col items-center border-[1.5px] border-[#2f5fd0] p-[1.5%]">
            <div className="flex h-full w-full flex-col items-center border border-[#d9e0f2] px-[8%] pt-[9%] text-center">
              <p className={cn("text-[0.6rem] font-bold tracking-wide", muted)}>HTL DORNBIRN</p>
              <p className="mt-1 text-[1.9rem] font-bold leading-tight">Zertifikat</p>
              <span className="mt-3 h-[2px] w-10 bg-[#2f5fd0]" />
              <p className={cn("mt-5 text-[0.65rem]", muted)}>Hiermit wird bestätigt, dass</p>
              <p className="mt-1 text-[1.3rem] font-bold leading-tight">{name}</p>
              <p className={cn("mt-2 text-[0.65rem]", muted)}>das Modul</p>
              <p className="mt-1 text-[0.95rem] font-bold text-[#2f5fd0]">„Erste-Hilfe-Kurs (16 h)“</p>
              <p className={cn("mt-2 text-[0.65rem]", muted)}>im Schuljahr 2025/26 erfolgreich besucht hat.</p>
              <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-left text-[0.6rem]">
                {[
                  ["Zeitraum", "27.04.2026 – 01.08.2026"],
                  ["Betreuung", "Rotes Kreuz"],
                  ["Umfang", "16 Stunden"],
                  ["Zertifikatsnummer", "FTM-2026-0001"],
                ].map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className={muted}>{k}</dt>
                    <dd className="font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-auto grid w-full grid-cols-2 gap-8 pb-[14%] text-left text-[0.5rem]">
                <div>
                  <p className="text-[0.6rem]">Dornbirn, 01.08.2026</p>
                  <p className={cn("mt-0.5 border-t border-[#6b7280] pt-0.5", muted)}>Ort, Datum</p>
                </div>
                <div>
                  <p className="text-[0.6rem]">&nbsp;</p>
                  <p className={cn("mt-0.5 border-t border-[#6b7280] pt-0.5", muted)}>Schulleitung</p>
                </div>
              </div>
              <p className={cn("pb-3 text-[0.45rem]", muted)}>Ausgestellt mit ChoiceFTM</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Lehrperson ─────────────────────────────────────────────────────────────────

function TeacherDashboard({ s, set, user }: PageProps) {
  const marked = Object.keys(s.attendance).length;
  const present = Object.values(s.attendance).filter((v) => v === "present").length;
  const mark = (id: string, v: "present" | "absent") => set({ attendance: { ...s.attendance, [id]: v }, saved: false });
  return (
    <>
      <PageTitle
        title={`Hallo ${user.firstName}`}
        description="Schuljahr 2026/27"
        actions={
          <Button data-tour="new-module" tabIndex={-1}>
            <Plus /> Neues Modul
          </Button>
        }
      />
      <Card className="mb-6 overflow-hidden border border-primary/30" data-tour="live-card">
        <div className="flex flex-wrap items-center gap-3 bg-primary/[0.08] px-5 py-3 sm:px-6">
          <Badge tone="danger">
            <Radio className="size-3" /> Läuft gerade
          </Badge>
          <span className="font-semibold">Fußball-AG</span>
          <span className="text-sm text-muted-foreground">14:00–15:30 · Turnhalle</span>
        </div>
        <div className="grid lg:grid-cols-[1fr_18rem]">
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="font-semibold">1. Anwesenheit kontrollieren</p>
              <Button
                size="sm"
                variant="secondary"
                data-tour="all-present"
                onClick={() => set({ attendance: Object.fromEntries(ALL_STUDENTS.map((id) => [id, s.attendance[id] ?? "present"])), saved: false })}
              >
                Alle anwesend
              </Button>
            </div>
            <p className="mb-3 text-sm text-muted-foreground">{STUDENTS.length - marked} noch nicht erfasst</p>
            <ul className="divide-y divide-foreground/[0.06] rounded-[14px] bg-surface/60">
              {STUDENTS.map((st, i) => (
                <li key={st.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span>
                    {st.name} <span className="text-xs text-muted-foreground">{st.cls}</span>
                  </span>
                  <span className="flex gap-1.5" data-tour={i === 0 ? "first-student" : undefined}>
                    {(["present", "absent"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        data-tour={i === 0 && v === "present" ? "present-first" : undefined}
                        onClick={() => mark(st.id, v)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-sm transition-colors",
                          s.attendance[st.id] === v
                            ? v === "present"
                              ? "border-success bg-success text-white"
                              : "border-danger bg-danger text-white"
                            : "border-foreground/[0.12] text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {v === "present" ? "Anwesend" : "Abwesend"}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button data-tour="save-attendance" disabled={marked === 0} onClick={() => set({ saved: true })}>
                <ClipboardCheck /> Anwesenheit speichern
              </Button>
              {s.saved && <span className="text-sm text-success">Gespeichert: {present} anwesend.</span>}
            </div>
          </div>
          <div className="border-t border-foreground/[0.06] p-5 sm:p-6 lg:border-l lg:border-t-0" data-tour="overview">
            <p className="font-semibold">2. Überblick</p>
            <p className="mt-2 text-xs text-muted-foreground">Bisherige Anwesenheitsquote je Teilnehmer</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {STUDENTS.map((st) => (
                <li key={st.id} className="flex items-center justify-between">
                  {st.name}
                  <Badge tone={quotaTone(st.quota)} dot>
                    {st.quota} % anwesend
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Meine Module</CardTitle>
        </CardHeader>
        <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06] text-sm">
          {MODULES.filter((m) => m.teacher === "Thomas Lehrer").map((m) => (
            <li key={m.id} className="flex items-center justify-between px-5 py-3 sm:px-6">
              <span className="font-medium">{m.title}</span>
              <span className="tabular text-muted-foreground">
                {m.enrolled} / {m.max}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

// Administration ─────────────────────────────────────────────────────────────

function AdminDashboard({ user }: PageProps) {
  const classes = [
    ["3aWF", 24, 31, 3],
    ["3bWF", 22, 44, 1],
    ["4aWF", 20, 52, 0],
    ["4bWF", 18, 39, 4],
    ["5aWF", 16, 61, 0],
  ] as const;
  return (
    <>
      <PageTitle title={`Hallo ${user.firstName}`} description="Übersicht · Schuljahr 2026/27" />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          ["Schüler", "100", UserRound],
          ["Module", "24", LayoutGrid],
          ["Ø Stunden je Schüler", "45 h", Award],
        ].map(([label, value, Icon]) => {
          const I = Icon as LucideIcon;
          return (
            <Card key={label as string} className="p-5">
              <I className="size-5 text-primary" aria-hidden />
              <p className="mt-3 text-sm text-muted-foreground">{label as string}</p>
              <p className="text-2xl font-semibold">{value as string}</p>
            </Card>
          );
        })}
      </div>
      <Card data-tour="admin-classes">
        <CardHeader>
          <CardTitle>Stunden je Klasse</CardTitle>
          <CardDescription>Klick auf eine Klasse zeigt die einzelnen Schüler.</CardDescription>
        </CardHeader>
        <Table>
          <THead>
            <tr>
              <TH>Klasse</TH>
              <TH>Schüler</TH>
              <TH>Ø Stunden</TH>
              <TH>Zu wenig zugeteilt</TH>
            </tr>
          </THead>
          <TBody>
            {classes.map(([c, n, h, low]) => (
              <TR key={c}>
                <TD className="font-medium text-primary">{c}</TD>
                <TD>{n}</TD>
                <TD>{h} h</TD>
                <TD>{low ? <Badge tone="warning">{low} Schüler</Badge> : <Badge tone="success">alle ok</Badge>}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}

function AdminModules() {
  return (
    <>
      <PageTitle
        title="Module"
        description="Schuljahr 2026/27"
        actions={
          <>
            <Button variant="secondary" tabIndex={-1}>
              <Download /> CSV
            </Button>
            <Button tabIndex={-1}>
              <Plus /> Neues Modul
            </Button>
          </>
        }
      />
      <Card data-tour="admin-modules">
        <Table>
          <THead>
            <tr>
              <TH>Nr.</TH>
              <TH>Modul</TH>
              <TH className="hidden sm:table-cell">Lehrperson</TH>
              <TH>Plätze</TH>
            </tr>
          </THead>
          <TBody>
            {MODULES.map((m) => (
              <TR key={m.id}>
                <TD>{m.nr}</TD>
                <TD className="font-medium">
                  {m.title} <Badge>{CATEGORY_LABELS[m.category]}</Badge>
                </TD>
                <TD className="hidden sm:table-cell">{m.teacher}</TD>
                <TD className="tabular">
                  {m.enrolled} / {m.max}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}

function AdminPeople() {
  return (
    <>
      <PageTitle
        title="Personen"
        actions={
          <Button tabIndex={-1}>
            <Plus /> Person anlegen
          </Button>
        }
      />
      <Card data-tour="people">
        <div className="p-4 sm:p-5">
          <div className="flex h-11 items-center gap-2 rounded-[14px] bg-foreground/[0.05] px-3.5 text-sm text-muted-foreground">
            <Search className="size-4" aria-hidden /> Name, E-Mail oder Klasse
          </div>
        </div>
        <Table>
          <THead>
            <tr>
              <TH>Name</TH>
              <TH>Rolle</TH>
              <TH className="hidden sm:table-cell">Klasse</TH>
            </tr>
          </THead>
          <TBody>
            {[
              ["Thomas Lehrer", "Lehrperson", "–"],
              ["Sabine Winkler", "Lehrperson", "–"],
              ["Felix Hofer", "Schüler", "3a"],
              ["Hannah Steiner", "Schüler", "3a"],
              ["Anna Wagner", "Schüler", "3b"],
            ].map(([n, r, c]) => (
              <TR key={n}>
                <TD className="font-medium">
                  {n}
                </TD>
                <TD>
                  <Badge tone={r === "Schüler" ? "neutral" : "primary"}>{r}</Badge>
                </TD>
                <TD className="hidden sm:table-cell">{c}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
