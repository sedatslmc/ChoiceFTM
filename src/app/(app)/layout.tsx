import { asc, inArray, and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { memo } from "@/lib/memo";
import { getPresenter, getRealUser, isGuest, requireUser, type SessionUser } from "@/lib/auth/session";
import { getActiveYear, headedClasses, liveSessions, upcomingSessions } from "@/lib/data";
import { semester2Start } from "@/lib/rules";
import { addDays, zonedToUtc } from "@/lib/time";
import { AppShell } from "@/components/layout/app-shell";
import { PresenterRail, type PresenterData } from "@/components/layout/presenter-rail";
import { fullName } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Lehrpersonen sehen auf jeder Seite einen Hinweis, wenn gerade ein eigener Termin läuft.
  const [[live], headOf, presenter, real, guest] = await Promise.all([
    user.role === "TEACHER" ? liveSessions(user.id) : Promise.resolve([]),
    user.role === "TEACHER" ? headedClasses(user.id) : Promise.resolve([]),
    presenterData(user),
    getRealUser(),
    isGuest(),
  ]);
  // Pflicht-Einführung beim ersten Login, aber nicht, während ein Administrator als jemand anderes schaut,
  // und nicht im Gastzugang (Zuschauer einer Präsentation sollen gleich loslegen; „?“ startet sie trotzdem).
  const tutorialRequired = !guest && real?.id === user.id && !user.tutorialDoneAt;
  return (
    <AppShell user={user} live={live ? { title: live.title } : undefined} tutorialRequired={tutorialRequired} guest={guest} headOf={headOf}>
      {children}
      {presenter && <PresenterRail data={presenter} />}
    </AppShell>
  );
}

/** Daten für die Tools-Leiste rechts (nur für Administratoren, solange sie eingeblendet ist). */
async function presenterData(viewing: SessionUser): Promise<PresenterData | null> {
  const presenter = await getPresenter();
  if (!presenter) return null;
  const [people, year] = await Promise.all([
    // Liste für „Ansicht wechseln“: auf jeder Seite gebraucht, ändert sich selten.
    memo("presenterPeople", [], async () =>
      (await getDb())
        .select({
          id: schema.users.id,
          firstName: schema.users.firstName,
          lastName: schema.users.lastName,
          email: schema.users.email,
          role: schema.users.role,
          className: schema.users.className,
        })
        .from(schema.users)
        .where(and(eq(schema.users.active, true), inArray(schema.users.role, ["TEACHER", "STUDENT"])))
        .orderBy(asc(schema.users.lastName), asc(schema.users.firstName)),
    ),
    getActiveYear(),
  ]);

  const jumps: PresenterData["jumps"] = [];
  if (year) {
    const [next] = await upcomingSessions(
      year.id,
      viewing.role === "TEACHER" ? { teacherId: viewing.id } : viewing.role === "STUDENT" ? { studentId: viewing.id } : {},
      1,
    );
    if (next) jumps.push({ key: "live", label: "Nächster Termin live", hint: next.title, at: next.startsAt + 10 * 60000 });
    jumps.push({ key: "start", label: "Schuljahresanfang", hint: year.name, at: zonedToUtc(year.startDate, "07:00").getTime() });
    jumps.push({ key: "sem1", label: "Ende 1. Semester", hint: year.name, at: zonedToUtc(addDays(semester2Start(year), -1), "18:00").getTime() });
    jumps.push({ key: "year", label: "Schuljahresende", hint: year.name, at: zonedToUtc(year.endDate, "18:00").getTime() });
  }

  const preferred = (role: "TEACHER" | "STUDENT") =>
    (people.find((p) => p.role === role && p.email.startsWith("test.")) ?? people.find((p) => p.role === role))?.id ?? null;

  return {
    adminName: presenter.admin.firstName,
    viewing: { id: viewing.id, role: viewing.role, name: fullName(viewing), className: viewing.className },
    people: people.map((p) => ({ id: p.id, firstName: p.firstName, lastName: p.lastName, role: p.role, className: p.className })),
    preferred: { TEACHER: preferred("TEACHER"), STUDENT: preferred("STUDENT") },
    clockOffset: presenter.clockOffset,
    jumps,
  };
}
