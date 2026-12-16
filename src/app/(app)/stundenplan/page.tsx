import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Check, ChevronLeft, ChevronRight, MapPin, School, X } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { canManageModule } from "@/lib/auth/permissions";
import { categoryLabel } from "@/lib/categories";
import { categoryColor } from "@/lib/category-colors";
import { IconTile, ModuleIconTile } from "@/components/app/icon-tile";
import { getNow } from "@/lib/clock";
import {
  classesWithStudents, getActiveYear, lessonsOf, getCategories, headedClasses, nextTimetableSession, timetableSessions,
  type TimetableScope, type TimetableSession,
} from "@/lib/data";
import { addDays, utcToZoned, zonedToUtc } from "@/lib/time";
import { hourRange, isoWeek, mondayOf, placeSessions, visibleDays, weekFromParam, weekLessons, type LessonBlock, type Placed } from "@/lib/timetable";
import { cn, formatHours, formatTimeRange, LOCALE } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ViewSelect } from "./view-select";

export const metadata: Metadata = { title: "Stundenplan" };

/** Höhe einer Stunde im Raster (px) */
const HOUR_PX = 72;
const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const WEEKDAYS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

const fmtDay = (day: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { ...opts, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/**
 * Stundenplan: alle Termine einer Woche als Raster (Desktop) bzw. Tagesliste (Handy), farbig nach
 * Kategorie. Schüler sehen ihre gebuchten Module, Lehrpersonen ihre eigenen (Klassenvorstände
 * auch die ihrer Klasse), die Administration alle Module oder die einer Klasse.
 */
export default async function TimetablePage({ searchParams }: { searchParams: Promise<{ woche?: string; ansicht?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const now = await getNow();
  const today = utcToZoned(new Date(now)).day;
  const monday = weekFromParam(params.woche, today);
  const weekEnd = addDays(monday, 7);

  // Auswahl: wessen Stundenplan?
  const classes = user.role === "ADMIN" ? await classesWithStudents() : user.role === "TEACHER" ? await headedClasses(user.id) : [];
  const requested = params.ansicht?.startsWith("klasse:") ? params.ansicht.slice(7) : null;
  const klasse = requested && classes.includes(requested) ? requested : null;
  const scope: TimetableScope = klasse
    ? { className: klasse }
    : user.role === "STUDENT"
      ? { studentId: user.id }
      : user.role === "TEACHER"
        ? { teacherId: user.id }
        : { all: true };
  const viewOptions =
    user.role === "STUDENT" || classes.length === 0
      ? []
      : [{ value: "", label: user.role === "ADMIN" ? "Alle Module" : "Meine Module" }, ...classes.map((c) => ({ value: `klasse:${c}`, label: `Klasse ${c}` }))];

  const from = zonedToUtc(monday, "00:00").getTime();
  const to = zonedToUtc(weekEnd, "00:00").getTime();
  // Normaler Unterricht: Klasse (Schüler, Klassenansicht) bzw. eigene Stunden einer Lehrperson
  const lessonClass = klasse ?? (user.role === "STUDENT" ? user.className : null);
  const lessonOwner = lessonClass ? { className: lessonClass } : user.role === "TEACHER" ? { teacherId: user.id } : null;
  const [sessions, categories, next, year] = await Promise.all([
    timetableSessions(scope, from, to),
    getCategories(),
    nextTimetableSession(scope, to),
    getActiveYear(),
  ]);
  const lessonRows = year && lessonOwner ? await lessonsOf(year.id, lessonOwner) : [];
  const lessons = weekLessons(
    monday,
    lessonRows.map((l) => ({ ...l, detail: lessonClass ? (l.teacher?.lastName ?? null) : `Klasse ${l.className}` })),
    year,
  );
  const placed = placeSessions(monday, sessions);
  const range = hourRange([...placed, ...lessons]);
  const dayCount = visibleDays([...placed, ...lessons]);
  const days = Array.from({ length: dayCount }, (_, i) => addDays(monday, i));
  const totalMinutes = sessions.reduce((s, x) => s + x.durationMinutes, 0);
  // Kategorien der Woche für die Legende (mit Farbe und Icon der Kategorie)
  const usedCategories = [...new Map(sessions.map((s) => [s.category, s])).values()];

  const canOpen = (s: TimetableSession) =>
    user.role === "ADMIN" || (user.role === "STUDENT" && "studentId" in scope) || canManageModule(user, s);
  const weekLink = (day: string) => {
    const p = new URLSearchParams({ woche: day });
    if (klasse) p.set("ansicht", `klasse:${klasse}`);
    return `/stundenplan?${p}`;
  };
  const thisWeek = weekFromParam(undefined, today);
  const nowMin = (() => {
    const t = utcToZoned(new Date(now)).time.split(":").map(Number) as [number, number];
    return t[0] * 60 + t[1];
  })();

  const whose = klasse ? `Klasse ${klasse}` : user.role === "STUDENT" ? "Deine gebuchten Module" : user.role === "TEACHER" ? "Deine Module" : "Alle Module";

  return (
    <>
      <PageHeader
        title="Stundenplan"
        description={
          <>
            {whose} · KW {isoWeek(monday)}, {fmtDay(monday, { day: "numeric", month: "long" })} bis{" "}
            {fmtDay(addDays(monday, dayCount - 1), { day: "numeric", month: "long", year: "numeric" })}
          </>
        }
        actions={
          <div className="flex items-center gap-1">
            <Link href={weekLink(addDays(monday, -7))} className={buttonVariants({ variant: "secondary", size: "icon" })} aria-label="Vorige Woche">
              <ChevronLeft />
            </Link>
            <Link href={weekLink(thisWeek)} className={buttonVariants({ variant: monday === thisWeek ? "ghost" : "secondary" })} aria-disabled={monday === thisWeek}>
              Diese Woche
            </Link>
            <Link href={weekLink(addDays(monday, 7))} className={buttonVariants({ variant: "secondary", size: "icon" })} aria-label="Nächste Woche">
              <ChevronRight />
            </Link>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {viewOptions.length > 0 ? <ViewSelect options={viewOptions} value={klasse ? `klasse:${klasse}` : ""} week={monday} /> : <span />}
        {sessions.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {sessions.length === 1 ? "1 Wahlmodul-Termin" : `${sessions.length} Wahlmodul-Termine`} · {formatHours(totalMinutes)} in dieser Woche
          </p>
        )}
      </div>

      {sessions.length === 0 && lessons.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="In dieser Woche keine Termine"
            description={
              next
                ? `Der nächste Termin ist am ${fmtDay(utcToZoned(new Date(next)).day, { weekday: "long", day: "numeric", month: "long" })}.`
                : user.role === "STUDENT"
                  ? "Sobald du dich für Module anmeldest, erscheinen ihre Termine hier."
                  : "Hier erscheinen die Termine, sobald welche angelegt sind."
            }
            action={
              next ? (
                <Link href={weekLink(mondayOf(utcToZoned(new Date(next)).day))} className={buttonVariants()}>
                  Zum nächsten Termin
                </Link>
              ) : user.role === "STUDENT" ? (
                <Link href="/module" className={buttonVariants()}>
                  Module wählen
                </Link>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop/Tablet: Wochenraster */}
          <Card className="hidden overflow-hidden sm:block">
            <div className="grid" style={{ gridTemplateColumns: `3.5rem repeat(${dayCount}, minmax(0, 1fr))` }}>
              <div className="border-b border-foreground/[0.06]" />
              {days.map((day, i) => (
                <div
                  key={day}
                  className={cn(
                    "border-b border-l border-foreground/[0.06] px-2 py-2.5 text-center",
                    day === today && "bg-primary/[0.06]",
                  )}
                >
                  <p className={cn("text-xs font-medium text-muted-foreground", day === today && "text-primary")}>{WEEKDAYS[i]}</p>
                  <p className={cn("tabular text-lg font-semibold leading-tight", day === today && "text-primary")}>{fmtDay(day, { day: "numeric", month: "numeric" })}</p>
                  {i === 4 && <p className="text-[0.6875rem] font-medium text-muted-foreground">Wahlmodul-Tag</p>}
                </div>
              ))}

              {/* Zeitachse */}
              <div className="relative" style={{ height: ((range.to - range.from) / 60) * HOUR_PX }}>
                {Array.from({ length: (range.to - range.from) / 60 }, (_, h) => (
                  <span
                    key={h}
                    className="tabular absolute right-2 -translate-y-1/2 text-[0.6875rem] text-muted-foreground first:translate-y-0"
                    style={{ top: h * HOUR_PX }}
                  >
                    {String(range.from / 60 + h).padStart(2, "0")}:00
                  </span>
                ))}
              </div>

              {days.map((day, i) => (
                <div
                  key={day}
                  className={cn("relative border-l border-foreground/[0.06]", day === today && "bg-primary/[0.03]")}
                  style={{
                    backgroundImage: `repeating-linear-gradient(to bottom, hsl(var(--foreground) / 0.06) 0 1px, transparent 1px ${HOUR_PX}px)`,
                  }}
                >
                  {lessons
                    .filter((l) => l.dayIndex === i)
                    .map((l) => (
                      <LessonBox key={l.key} l={l} range={range} />
                    ))}
                  {placed
                    .filter((p) => p.dayIndex === i)
                    .map((p) => (
                      <Block key={p.id} s={p} range={range} href={canOpen(p) ? `/module/${p.moduleId}` : null} label={categoryLabel(categories, p.category)} past={p.startsAt + p.durationMinutes * 60000 <= now} />
                    ))}
                  {day === today && nowMin > range.from && nowMin < range.to && (
                    <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: `${((nowMin - range.from) / (range.to - range.from)) * 100}%` }} aria-label="Jetzt">
                      <span className="-ml-1 size-2 rounded-full bg-danger" />
                      <span className="h-px flex-1 bg-danger" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Handy: Tagesliste */}
          <div className="space-y-4 sm:hidden">
            {days.map((day, i) => {
              const items = placed.filter((p) => p.dayIndex === i);
              const dayLessons = lessons.filter((l) => l.dayIndex === i);
              if (items.length === 0 && dayLessons.length === 0) return null;
              return (
                <section key={day}>
                  <h2 className={cn("mb-2 text-sm font-semibold", day === today && "text-primary")}>
                    {WEEKDAYS_LONG[i]}, {fmtDay(day, { day: "numeric", month: "long" })}
                    {day === today && " · Heute"}
                  </h2>
                  <ul className="space-y-2">
                    {dayLessons.map((l) => (
                      <li key={l.key} className="flex gap-3 rounded-2xl border border-dashed border-foreground/15 px-3 py-2 text-sm text-muted-foreground">
                        <School className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <span className="tabular shrink-0">{l.time}</span>
                        <span className="truncate">
                          {l.subject}
                          {l.detail && ` · ${l.detail}`}
                        </span>
                      </li>
                    ))}
                    {items.map((p) => (
                      <li key={p.id}>
                        <AgendaItem s={p} href={canOpen(p) ? `/module/${p.moduleId}` : null} label={categoryLabel(categories, p.category)} />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          {/* Legende */}
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Kategorien">
            {lessons.length > 0 && (
              <li className="flex items-center gap-1.5">
                <span className="size-3.5 rounded border border-dashed border-foreground/25 bg-foreground/[0.06]" />{" "}
                {lessonClass ? "Normaler Unterricht" : "Dein Unterricht"}
              </li>
            )}
            {usedCategories.map((s) => (
              <li key={s.category} className="flex items-center gap-1.5">
                <IconTile icon={s.categoryIcon} color={s.color} size="xs" />
                {categoryLabel(categories, s.category)}
              </li>
            ))}
            {sessions.some((s) => s.present !== null) && (
              <>
                <li className="flex items-center gap-1.5">
                  <Check className="size-3.5 text-success" /> anwesend
                </li>
                <li className="flex items-center gap-1.5">
                  <X className="size-3.5 text-danger" /> abwesend
                </li>
              </>
            )}
          </ul>
        </>
      )}
    </>
  );
}

function Attendance({ present }: { present: number | null }) {
  if (present === null) return null;
  return present ? (
    <Check className="size-3.5 shrink-0 text-success" aria-label="anwesend" />
  ) : (
    <X className="size-3.5 shrink-0 text-danger" aria-label="abwesend" />
  );
}

/** Normaler Unterricht im Wochenraster: grau und gestrichelt, hinter den Wahlmodulen. */
function LessonBox({ l, range }: { l: LessonBlock; range: { from: number; to: number } }) {
  const span = range.to - range.from;
  return (
    <div
      className="absolute inset-x-0.5 overflow-hidden rounded-lg border border-dashed border-foreground/15 bg-foreground/[0.045] px-1.5 py-1 text-[0.75rem] text-muted-foreground"
      style={{ top: `calc(${((l.startMin - range.from) / span) * 100}% + 1px)`, height: `calc(${((l.endMin - l.startMin) / span) * 100}% - 2px)` }}
      title={[l.subject, l.detail, l.time].filter(Boolean).join(" · ")}
    >
      <span className="block truncate font-medium">{l.subject}</span>
      <span className="tabular block truncate">{l.detail ? `${l.detail} · ${l.time}` : l.time}</span>
    </div>
  );
}

/** Ein Termin im Wochenraster. */
function Block({
  s,
  range,
  href,
  label,
  past,
}: {
  s: Placed<TimetableSession>;
  range: { from: number; to: number };
  href: string | null;
  label: string;
  past: boolean;
}) {
  const span = range.to - range.from;
  const minutes = s.endMin - s.startMin;
  const short = minutes < 45;
  const style = {
    top: `calc(${((s.startMin - range.from) / span) * 100}% + 1px)`,
    height: `calc(${((s.endMin - s.startMin) / span) * 100}% - 2px)`,
    left: `calc(${(s.col / s.cols) * 100}% + 2px)`,
    width: `calc(${100 / s.cols}% - 4px)`,
    "--cat": categoryColor(s.category, s.color),
  } as React.CSSProperties;
  const content = (
    <>
      <span className="flex items-start gap-1">
        {!short && <ModuleIconTile m={s} size="xs" className="mt-px" />}
        <span className={cn("min-w-0 flex-1 font-semibold leading-tight", short ? "truncate" : "line-clamp-2")}>{s.title}</span>
        <Attendance present={s.present} />
      </span>
      {!short && <span className="tabular block truncate opacity-80">{formatTimeRange(s.startsAt, s.durationMinutes)}</span>}
      {minutes >= 60 && s.location && <span className="block truncate opacity-70">{s.location}</span>}
    </>
  );
  const className = cn(
    "absolute overflow-hidden rounded-lg border-l-[3px] border-[hsl(var(--cat))] bg-[hsl(var(--cat)/0.14)] px-1.5 py-1 text-[0.75rem] text-foreground transition-colors",
    href && "hover:bg-[hsl(var(--cat)/0.24)]",
    past && "opacity-70",
  );
  const title = `${s.title} · ${formatTimeRange(s.startsAt, s.durationMinutes)}${s.location ? ` · ${s.location}` : ""} · ${s.teacherName} · ${label}`;
  return href ? (
    <Link href={href} className={className} style={style} title={title}>
      {content}
    </Link>
  ) : (
    <div className={className} style={style} title={title}>
      {content}
    </div>
  );
}

/** Ein Termin in der Tagesliste auf dem Handy. */
function AgendaItem({ s, href, label }: { s: Placed<TimetableSession>; href: string | null; label: string }) {
  const content = (
    <>
      <ModuleIconTile m={s} size="md" />
      <span className="min-w-0 flex-1">
        <span className="tabular block text-sm font-medium text-muted-foreground">{formatTimeRange(s.startsAt, s.durationMinutes)}</span>
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="truncate">{s.title}</span>
          <Attendance present={s.present} />
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {label} · {s.teacherName}
        </span>
        {s.location && (
          <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
            <MapPin className="size-3" aria-hidden /> {s.location}
          </span>
        )}
      </span>
    </>
  );
  const className = "glass flex gap-3 rounded-2xl border-l-4 border-[hsl(var(--cat))] p-3";
  const style = { "--cat": categoryColor(s.category, s.color) } as React.CSSProperties;
  return href ? (
    <Link href={href} className={className} style={style}>
      {content}
    </Link>
  ) : (
    <div className={className} style={style}>
      {content}
    </div>
  );
}
