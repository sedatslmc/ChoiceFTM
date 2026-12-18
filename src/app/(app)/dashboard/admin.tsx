import Link from "next/link";
import { CheckCircle2, ChevronRight, DoorOpen, Download, Plus, Settings, Tags, UserPlus } from "lucide-react";
import type { SchoolYear } from "@/db/schema";
import { classHeadList, countUsers, getYears, listModules, missingAttendanceByModule, sessionsOnDay, studentTotals, teachersWithoutFirstName } from "@/lib/data";
import { parseClasses } from "@/lib/classes";
import { isLive, LIGHT_RANGES, semester2Start, semesterOf, type Light } from "@/lib/rules";
import { formatDate, formatDayShort, formatHours, formatTimeRange } from "@/lib/utils";
import { getNow, schoolToday } from "@/lib/clock";
import { LightBadge } from "@/components/app/badges";
import { YearSelect } from "@/components/app/year-select";
import { LinkSelect } from "@/components/app/link-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const EXPORTS = [
  ["module", "Module"],
  ["teilnehmer", "Teilnehmer je Modul"],
  ["stunden", "Stunden je Schüler"],
  ["nicht-zugeteilt", "Nicht zugeteilte Schüler"],
  ["erfolgreich", "Erfolgreiche Module"],
  ["anwesenheit", "Anwesenheit"],
] as const;

/** Kennzahl; mit `href` anklickbar, `alert` färbt die Zahl, wenn etwas zu tun ist. */
function Stat({ label, value, hint, href, alert }: { label: string; value: React.ReactNode; hint?: string; href?: string; alert?: boolean }) {
  const body = (
    <>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("tabular mt-1 text-2xl font-semibold", alert && "text-warning")}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="glass block rounded-2xl p-4 transition-colors hover:bg-foreground/[0.03]">
      {body}
    </Link>
  ) : (
    <div className="glass rounded-2xl p-4">{body}</div>
  );
}

/** Ein Punkt unter „Zu erledigen“: aufklappbar, mit Anzahl und Einträgen. */
function Todo({ title, count, tone = "warning", children }: { title: string; count: number; tone?: "warning" | "danger"; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-foreground/[0.04] sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 font-medium">
          <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
          {title}
        </span>
        <Badge tone={tone} className="tabular">
          {count}
        </Badge>
      </summary>
      <ul className="max-h-72 overflow-y-auto pb-2">{children}</ul>
    </details>
  );
}

function TodoItem({ href, children, right }: { href: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 py-1.5 pl-11 pr-5 text-sm hover:bg-foreground/[0.04] sm:pr-6">
        <span className="min-w-0">{children}</span>
        {right && <span className="tabular shrink-0 text-muted-foreground">{right}</span>}
      </Link>
    </li>
  );
}

/** Schüler nach Klasse gruppieren (Klassen natürlich sortiert, z. B. 2a vor 10a). */
function byClass<T extends { className: string | null }>(list: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const t of list) {
    const key = t.className ?? "Ohne Klasse";
    map.set(key, [...(map.get(key) ?? []), t]);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b, "de", { numeric: true }));
}

/**
 * Administrator: oben, was zu tun ist (fehlende Anwesenheit, zu wenig Teilnehmer, Schüler ohne
 * genug Stunden, Klassen ohne Klassenvorstand), daneben die Termine von heute und die Verwaltung,
 * darunter die Stunden je Klasse bzw. Schüler.
 */
export async function AdminDashboard({ year, lightFilter, classFilter }: { year: SchoolYear; lightFilter?: string; classFilter?: string }) {
  const today = await schoolToday();
  const [counts, modules, totals, years, heads, missing, todaySessions, now, noFirstName] = await Promise.all([
    countUsers(),
    listModules(year.id),
    studentTotals(year),
    getYears(),
    classHeadList(),
    missingAttendanceByModule(year.id),
    sessionsOnDay(year.id, today),
    getNow(),
    teachersWithoutFirstName(),
  ]);
  const n = (role: string) => counts.find((c) => c.role === role)?.n ?? 0;
  const enrollments = modules.reduce((s, m) => s + m.enrolled, 0);
  const insufficient = totals.filter((t) => t.insufficient);
  const withoutModule = totals.filter((t) => t.modules === 0);
  const withoutClass = totals.filter((t) => !t.className);
  const running = modules.filter((m) => m.endDate >= today);
  const underMin = running.filter((m) => m.enrolled < m.minParticipants);
  const full = running.filter((m) => m.enrolled >= m.maxParticipants);
  const noSessions = modules.filter((m) => m.sessionCount === 0);
  const yearClasses = parseClasses(year.classes);
  const studentClasses = new Set(totals.map((t) => t.className).filter((c): c is string => Boolean(c)));
  const classesWithoutHead = [...new Set([...yearClasses, ...studentClasses])]
    .filter((c) => !heads.has(c))
    .sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  const missingSessions = missing.reduce((s, m) => s + m.sessions, 0);
  const todoCount = missing.length + underMin.length + withoutModule.length + insufficient.length + classesWithoutHead.length + withoutClass.length + noSessions.length + noFirstName.length;

  const semester = semesterOf(today, year);
  const lights = (["green", "yellow", "red"] as Light[]).map((l) => ({ l, n: totals.filter((t) => t.light === l).length }));
  const filter = lights.some((x) => x.l === lightFilter) ? (lightFilter as Light) : undefined;
  const shown = filter ? totals.filter((t) => t.light === filter) : totals;
  const yearParam = year.active ? "" : `jahr=${year.id}&`;
  // Bei vielen Schülern zuerst nach Klassen: Übersicht je Klasse, Klick zeigt die Schüler der Klasse
  const classes = byClass(shown);
  const klasse = classFilter === "alle" || classes.some(([c]) => c === classFilter) ? classFilter : undefined;
  const students = klasse && klasse !== "alle" ? shown.filter((t) => (t.className ?? "Ohne Klasse") === klasse) : shown;
  const href = (p: { ampel?: string; klasse?: string }) =>
    `/dashboard?${yearParam}${p.ampel ? `ampel=${p.ampel}&` : ""}${p.klasse ? `klasse=${encodeURIComponent(p.klasse)}` : ""}#stunden`;

  return (
    <>
      <PageHeader
        title="Übersicht"
        description={`Schuljahr ${year.name}${year.active ? "" : " (Historie)"} · ${semester}. Semester${semester === 1 ? `, das 2. beginnt am ${formatDate(semester2Start(year))}` : ""} · Ziel ${year.targetHours} h pro Schüler`}
        actions={<YearSelect years={years} current={year.id} path="/dashboard" />}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Schüler" value={n("STUDENT")} hint={`${n("TEACHER")} Lehrpersonen · ${enrollments} Anmeldungen`} href="/benutzer?rolle=STUDENT" />
        <Stat
          label="Zu wenig Stunden gebucht"
          value={insufficient.length}
          hint={withoutModule.length ? `davon ${withoutModule.length} ohne Modul` : `unter ${year.targetHours} h`}
          alert={insufficient.length > 0}
        />
        <Stat
          label="Module"
          value={modules.length}
          hint={underMin.length ? `${underMin.length} unter Mindestzahl · ${full.length} voll` : `${full.length} voll`}
          href="/module"
          alert={underMin.length > 0}
        />
        <Stat
          label="Anwesenheit offen"
          value={missingSessions}
          hint={missingSessions ? `Termine in ${missing.length} ${missing.length === 1 ? "Modul" : "Modulen"}` : "alles eingetragen"}
          alert={missingSessions > 0}
        />
      </div>

      {/* Breit: links „Zu erledigen“ und direkt darunter „Stunden je Klasse“, rechts Heute + Verwaltung
          über beide Zeilen, damit unter einer kurzen To-do-Liste keine Lücke entsteht. Schmaler: untereinander. */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="h-fit xl:col-start-1 xl:row-start-1">
          <CardHeader>
            <CardTitle>Zu erledigen</CardTitle>
            <CardDescription>Aufklappen für Details, jeder Eintrag führt direkt zur richtigen Seite.</CardDescription>
          </CardHeader>
          {todoCount === 0 ? (
            <CardContent className="flex items-center gap-2 text-sm text-success">
              <CheckCircle2 className="size-4" /> Nichts offen.
            </CardContent>
          ) : (
            <div className="divide-y border-t">
              <Todo title="Anwesenheit nicht eingetragen" count={missing.length} tone="danger">
                {missing.map((m) => (
                  <TodoItem key={m.moduleId} href={`/module/${m.moduleId}/termin/${m.oldestSessionId}`} right={`${m.sessions} ${m.sessions === 1 ? "Termin" : "Termine"} · seit ${formatDayShort(m.oldestStartsAt)}`}>
                    {m.title} <span className="text-muted-foreground">· {m.teacherName}</span>
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Schüler ohne Modul" count={withoutModule.length} tone="danger">
                {withoutModule.map((t) => (
                  <TodoItem key={t.id} href={`/benutzer/${t.id}`} right={t.className ?? "ohne Klasse"}>
                    {t.lastName}, {t.firstName}
                  </TodoItem>
                ))}
              </Todo>
              <Todo title={`Unter ${year.targetHours} h gebucht`} count={insufficient.length}>
                {byClass(insufficient).map(([cls, list]) => (
                  <TodoItem key={cls} href={href({ klasse: cls })} right={`${list.length} Schüler`}>
                    Klasse {cls}
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Module unter der Mindestzahl" count={underMin.length}>
                {underMin.map((m) => (
                  <TodoItem key={m.id} href={`/module/${m.id}`} right={`${m.enrolled} / min. ${m.minParticipants}`}>
                    {m.title} <span className="text-muted-foreground">· ab {formatDate(m.startDate)}</span>
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Module ohne Termine" count={noSessions.length}>
                {noSessions.map((m) => (
                  <TodoItem key={m.id} href={`/module/${m.id}`} right={m.teacherName}>
                    {m.title}
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Klassen ohne Klassenvorstand" count={classesWithoutHead.length}>
                {classesWithoutHead.map((c) => (
                  <TodoItem key={c} href={`/schuljahre/${year.id}#klassenvorstaende`}>
                    Klasse {c}
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Lehrpersonen ohne Vornamen" count={noFirstName.length}>
                <TodoItem href="/benutzer/vornamen" right="alle auf einmal">
                  <span className="font-medium text-primary">Vornamen eintragen</span>
                </TodoItem>
                {noFirstName.map((t) => (
                  <TodoItem key={t.id} href={`/benutzer/${t.id}`} right={t.shortCode}>
                    {t.lastName}
                  </TodoItem>
                ))}
              </Todo>
              <Todo title="Schüler ohne Klasse" count={withoutClass.length}>
                {withoutClass.map((t) => (
                  <TodoItem key={t.id} href={`/benutzer/${t.id}`}>
                    {t.lastName}, {t.firstName}
                  </TodoItem>
                ))}
              </Todo>
            </div>
          )}
        </Card>

        <div className="space-y-6 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:block xl:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Heute</CardTitle>
              <CardDescription>{todaySessions.length ? `${todaySessions.length} Termine` : "Keine Termine."}</CardDescription>
            </CardHeader>
            {todaySessions.length > 0 && (
              <ul className="max-h-80 divide-y overflow-y-auto border-t">
                {todaySessions.map((s) => {
                  const live = isLive(s, now);
                  const over = s.startsAt + s.durationMinutes * 60000 < now;
                  return (
                    <li key={s.id}>
                      <Link href={`/module/${s.moduleId}/termin/${s.id}`} className="block px-5 py-2.5 text-sm hover:bg-foreground/[0.04] sm:px-6">
                        <span className="flex items-center justify-between gap-2">
                          <span className="tabular text-muted-foreground">{formatTimeRange(s.startsAt, s.durationMinutes)}</span>
                          {live ? (
                            <Badge tone="success" dot>
                              läuft
                            </Badge>
                          ) : over && s.recorded < s.enrolled ? (
                            <Badge tone="danger">Anwesenheit fehlt</Badge>
                          ) : over ? (
                            <Badge tone="neutral">erledigt</Badge>
                          ) : null}
                        </span>
                        <span className="block font-medium">{s.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {s.teacherName}
                          {s.location ? ` · ${s.location}` : ""} · {s.enrolled} Teilnehmer
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Verwaltung</CardTitle>
            </CardHeader>
            <ul className="border-t py-1 text-sm">
              {(
                [
                  [`/schuljahre/${year.id}`, Settings, "Schuljahr, Klassen & Klassenvorstände"],
                  ["/kategorien", Tags, "Modulkategorien"],
                  ["/raeume", DoorOpen, "Räume (HTL Dornbirn, WIFI)"],
                  ["/module/neu", Plus, "Neues Modul"],
                  ["/benutzer/neu", UserPlus, "Person anlegen oder importieren"],
                ] as const
              ).map(([to, Icon, label]) => (
                <li key={to}>
                  <Link href={to} className="flex items-center gap-2.5 px-5 py-2 hover:bg-foreground/[0.04] sm:px-6">
                    <Icon className="size-4 text-primary" /> {label}
                  </Link>
                </li>
              ))}
              <li>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-2.5 px-5 py-2 hover:bg-foreground/[0.04] sm:px-6 [&::-webkit-details-marker]:hidden">
                    <Download className="size-4 text-primary" /> CSV-Exporte
                    <ChevronRight className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                  </summary>
                  <ul className="pb-1">
                    {EXPORTS.map(([key, label]) => (
                      <li key={key}>
                        <a href={`/api/export/${key}?jahr=${year.id}`} className="block py-1.5 pl-12 pr-5 hover:bg-foreground/[0.04]">
                          {label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            </ul>
          </Card>
        </div>

        <Card id="stunden" className="min-w-0 scroll-mt-24 xl:col-start-1 xl:row-start-2">
          <CardHeader>
            <CardTitle>Stunden je Klasse</CardTitle>
            <CardDescription>
              Ziel: {year.targetHours} h pro Schüler im Schuljahr. <strong className="font-medium text-foreground">Besucht</strong> sind die Stunden, die schon stattgefunden
              haben, <strong className="font-medium text-foreground">gebucht</strong> alle Stunden der gewählten Module zusammen. Wähle eine Klasse, um ihre Schüler einzeln zu sehen.
            </CardDescription>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
              <LinkSelect
                id="klasse"
                label="Klasse"
                value={href({ ampel: filter, klasse })}
                options={[
                  { href: href({ ampel: filter }), label: "Alle Klassen (Übersicht)" },
                  ...classes.map(([cls, list]) => ({ href: href({ ampel: filter, klasse: cls }), label: `${cls} (${list.length} Schüler)` })),
                  { href: href({ ampel: filter, klasse: "alle" }), label: "Alle Schüler einzeln" },
                ]}
              />
              <LinkSelect
                id="anwesenheit"
                label="Anwesenheit"
                value={href({ ampel: filter, klasse })}
                options={[
                  { href: href({ klasse }), label: `Alle Schüler (${totals.length})` },
                  ...lights.map(({ l, n }) => ({ href: href({ ampel: l, klasse }), label: `${LIGHT_RANGES[l]} anwesend (${n})` })),
                ]}
              />
            </div>
          </CardHeader>
          {shown.length === 0 ? (
            <CardContent className="text-sm text-muted-foreground">Keine Schüler in dieser Auswahl.</CardContent>
          ) : !klasse ? (
            <Table>
              <THead>
                <TR className="whitespace-nowrap">
                  <TH>Klasse</TH>
                  <TH className="hidden lg:table-cell">Klassenvorstand</TH>
                  <TH>Schüler</TH>
                  <TH title="Durchschnitt der Stunden, die die Schüler schon besucht haben">Ø besucht</TH>
                  <TH className="hidden md:table-cell" title="Durchschnitt der Stunden aus allen gebuchten Modulen, auch künftige">Ø gebucht</TH>
                  <TH className="hidden md:table-cell" title={`Schüler, deren gebuchte Module zusammen unter ${year.targetHours} h liegen`}>Unter {year.targetHours} h gebucht</TH>
                  <TH className="hidden sm:table-cell" title="Wie viele Schüler der Klasse welche Anwesenheitsquote haben">Anwesenheit</TH>
                </TR>
              </THead>
              <TBody>
                {classes.map(([cls, list]) => {
                  const avg = (key: "completedMinutes" | "plannedMinutes") => Math.round(list.reduce((sum, t) => sum + t[key], 0) / list.length);
                  const few = list.filter((t) => t.insufficient).length;
                  const none = list.filter((t) => t.modules === 0).length;
                  return (
                    <TR key={cls}>
                      <TD>
                        <Link href={href({ ampel: filter, klasse: cls })} scroll={false} className="font-medium hover:text-primary">
                          {cls}
                        </Link>
                      </TD>
                      <TD className="hidden lg:table-cell">
                        {heads.get(cls)?.teacherName ?? (
                          <Link href={`/schuljahre/${year.id}#klassenvorstaende`} className="text-warning hover:underline">
                            fehlt
                          </Link>
                        )}
                      </TD>
                      <TD className="tabular">{list.length}</TD>
                      <TD className="tabular">{formatHours(avg("completedMinutes"))}</TD>
                      <TD className="tabular hidden md:table-cell">{formatHours(avg("plannedMinutes"))}</TD>
                      <TD className="tabular hidden whitespace-nowrap md:table-cell">
                        {few > 0 ? <Badge tone="warning">{few} Schüler</Badge> : "–"}
                        {none > 0 && (
                          <Badge tone="danger" className="ml-1.5">
                            {none} ohne Modul
                          </Badge>
                        )}
                      </TD>
                      <TD className="hidden sm:table-cell">
                        <span className="flex flex-wrap gap-1.5">
                          {(["green", "yellow", "red"] as Light[]).map((l) => {
                            const n = list.filter((t) => t.light === l).length;
                            return n > 0 ? <LightBadge key={l} light={l} quota={null} label={`${n} Schüler ${LIGHT_RANGES[l]}`} /> : null;
                          })}
                        </span>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Name</TH>
                  <TH className="hidden sm:table-cell">Klasse</TH>
                  <TH>Besucht</TH>
                  <TH className="hidden md:table-cell">Gebucht</TH>
                  <TH className="hidden md:table-cell">Module</TH>
                  <TH>Anwesenheit</TH>
                </TR>
              </THead>
              <TBody>
                {students.map((t) => (
                  <TR key={t.id}>
                    <TD>
                      <Link href={`/benutzer/${t.id}`} className="font-medium hover:text-primary">
                        {t.lastName}, {t.firstName}
                      </Link>
                    </TD>
                    <TD className="hidden sm:table-cell">{t.className ?? "–"}</TD>
                    <TD className="tabular">{formatHours(t.completedMinutes)}</TD>
                    <TD className="tabular hidden md:table-cell">
                      {formatHours(t.plannedMinutes)}
                      {t.insufficient && (
                        <Badge tone="warning" className="ml-1.5">
                          zu wenig
                        </Badge>
                      )}
                    </TD>
                    <TD className="tabular hidden md:table-cell">{t.modules || <Badge tone="danger">keins</Badge>}</TD>
                    <TD>
                      <LightBadge light={t.light} quota={t.quota} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
