import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, DoorOpen, Download, Plus, SearchX, Tags } from "lucide-react";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { categoryLabel } from "@/lib/categories";
import { KIND_LABELS } from "@/lib/module-kinds";
import { gradeAllowed, gradesLabel } from "@/lib/classes";
import { getCategories, getYears, listModules, moduleSessionDays, studentClashes, studentLimitBlocks, yearFromParam, type ModuleRow } from "@/lib/data";
import { REGISTRATION_LABELS, registrationStatus, semester2Start, semesterOf, undoEnrollDeadline } from "@/lib/rules";
import { formatCurrency, formatDate, formatHours } from "@/lib/utils";
import { YearSelect } from "@/components/app/year-select";
import { FlashToast } from "@/components/app/toast";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ModuleTable, type ModuleTableGroup, type ModuleTableRow } from "./module-table";
import { ModuleFilters } from "./module-filters";
import { getNow } from "@/lib/clock";
import { utcToZoned } from "@/lib/time";

export const metadata: Metadata = { title: "Module" };

export default async function ModulesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const { jahr } = params;
  const year = await yearFromParam(jahr);
  const isStudent = user.role === "STUDENT";
  const title = user.role === "TEACHER" ? "Meine Module" : isStudent ? "Module wählen" : "Module";

  if (!year)
    return (
      <>
        <PageHeader title={title} />
        <Card>
          <EmptyState icon={BookOpen} title="Noch kein Schuljahr angelegt" />
        </Card>
      </>
    );

  const modules = await listModules(year.id, user.role === "TEACHER" ? { teacherId: user.id } : {});
  // Eigene Anmeldungen: Modul → Zeitpunkt der Anmeldung (für „Wieder abmelden“, siehe undoEnrollDeadline)
  const mine = isStudent
    ? new Map(
        (
          await (await getDb())
            .select({ id: schema.enrollments.moduleId, at: schema.enrollments.createdAt })
            .from(schema.enrollments)
            .where(eq(schema.enrollments.studentId, user.id))
        ).map((e) => [e.id, +e.at]),
      )
    : new Map<string, number>();
  const [clashes, limited] = isStudent
    ? await Promise.all([studentClashes(user.id, year.id), studentLimitBlocks(user.id, year)])
    : [new Map(), new Set<string>()];
  const now = await getNow();
  const today = utcToZoned(new Date(now)).day;
  // Schüler sehen nur Module für ihre Klassenstufe (eigene Anmeldungen bleiben sichtbar)
  const offered = isStudent
    ? modules.filter((m) => mine.has(m.id) || (m.endDate >= today && gradeAllowed(m.grades, user.className)))
    : modules;
  // Gefiltert wird im Browser (ModuleFilters): sofort und ohne dass schnelle Filterwechsel sich überholen.
  const [sessionDays, categories] = await Promise.all([moduleSessionDays(year.id), getCategories()]);
  const filterData = offered.map((m) => ({
    id: m.id, number: m.number, title: m.title, category: m.category, description: m.description, partner: m.partner,
    location: m.location, teacherId: m.teacherId, coTeacherIds: m.coTeacherIds, teacherName: m.teacherName,
    plannedMinutes: m.plannedMinutes, startDate: m.startDate, endDate: m.endDate, kind: m.kind,
    days: [...(sessionDays.get(m.id) ?? [])],
  }));
  const teachers = new Map<string, string>();
  for (const m of offered) {
    teachers.set(m.teacherId, m.primaryTeacherName);
    for (const t of m.coTeachers) teachers.set(t.id, t.name);
  }
  const teacherOptions = [...teachers].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const current = semesterOf(today, year);
  const row = (m: ModuleRow): ModuleTableRow => {
    const enrolledMine = mine.has(m.id);
    const status = registrationStatus(m, today, now);
    return {
      id: m.id, number: m.number, title: m.title, icon: m.icon, categoryIcon: m.categoryIcon, color: m.color, enrolledMine,
      category: categoryLabel(categories, m.category), highlight: Boolean(categories.find((c) => c.key === m.category)?.highlight),
      kind: KIND_LABELS[m.kind], social: m.kind === "SOZIAL", grades: gradesLabel(m.grades) || null,
      info: [m.partner, m.teacherName, m.location, m.costCents ? formatCurrency(m.costCents) : ""].filter(Boolean).join(" · "),
      dates: `${formatDate(m.startDate)} – ${formatDate(m.endDate)}`, hours: formatHours(m.plannedMinutes), sessionCount: m.sessionCount,
      enrolled: m.enrolled, min: m.minParticipants, max: m.maxParticipants,
      action: !isStudent ? undefined
        : enrolledMine ? { undo: undoEnrollDeadline(mine.get(m.id)!, m.registrationEnd, now) }
        : status !== "open" && status !== "late" ? { closed: REGISTRATION_LABELS[status] }
        : { clash: clashes.get(m.id)?.otherTitle, limited: limited.has(m.id) },
    };
  };
  const groups: ModuleTableGroup[] = ([1, 2] as const)
    .map((sem) => ({ sem, current: sem === current, rows: offered.filter((m) => semesterOf(m.startDate, year) === sem).map(row) }))
    .filter((g) => g.rows.length > 0)
    .sort((a, b) => (a.sem === current ? -1 : b.sem === current ? 1 : a.sem - b.sem));

  return (
    <>
      <PageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            Schuljahr {year.name} · gerade {current}. Semester
          </span>
        }
        actions={
          <>
            {user.role === "ADMIN" && <YearSelect years={await getYears()} current={year.id} path="/module" />}
            {user.role === "ADMIN" && (
              <Link href="/kategorien" className={buttonVariants({ variant: "secondary" })}>
                <Tags /> Kategorien
              </Link>
            )}
            {user.role === "ADMIN" && (
              <Link href="/raeume" className={buttonVariants({ variant: "secondary" })}>
                <DoorOpen /> Räume
              </Link>
            )}
            {user.role === "ADMIN" && (
              <a href={`/api/export/module?jahr=${year.id}`} className={buttonVariants({ variant: "secondary" })}>
                <Download /> CSV
              </a>
            )}
            {!isStudent && (
              <Link href="/module/neu" className={buttonVariants()}>
                <Plus /> Neues Modul
              </Link>
            )}
          </>
        }
      />
      <FlashToast param="geloescht" message="Modul gelöscht." />
      {params.angelegt && (
        <FlashToast param="angelegt" message={`Modul angelegt mit ${Number(params.angelegt) || 0} Terminen.`} />
      )}
      {isStudent && (
        <Alert tone="info" className="mb-4">
          Jedes Wahlmodul dauert mindestens ein Semester. Danach kannst du neu wählen. Ziel im Schuljahr: {year.targetHours} Stunden.
        </Alert>
      )}
      {offered.length > 0 && <ModuleFilters teachers={teacherOptions} categories={categories} modules={filterData} semester2={semester2Start(year)} />}
      {offered.length > 0 && (
        <Card data-filter-empty className="hidden">
          <EmptyState icon={SearchX} title="Kein Modul gefunden" description="Ändere die Suche oder setze die Filter zurück." />
        </Card>
      )}
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="Noch keine Module"
            description={isStudent ? "Sobald Module angeboten werden, erscheinen sie hier." : "Lege das erste Modul an."}
          />
        </Card>
      ) : (
        <ModuleTable groups={groups} isStudent={isStudent} />
      )}
    </>
  );
}
