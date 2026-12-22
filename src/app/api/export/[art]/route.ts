import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { canManageModule } from "@/lib/auth/permissions";
import { AuthorizationError, getCurrentUser } from "@/lib/auth/session";
import { csvResponse, toCsv, type CsvValue } from "@/lib/csv";
import { enrollmentStats, getModule, headedClasses, listModules, moduleNumbers, studentTotals, yearFromParam } from "@/lib/data";
import { LIGHT_RANGES, targetMinutes } from "@/lib/rules";
import { utcToZoned } from "@/lib/time";
import { minutesToHours } from "@/lib/utils";
import { attendanceVisible, getNow, simulatedAbsentSql, simulatedSessionSql } from "@/lib/clock";

/**
 * CSV-Exporte (Excel-tauglich, Semikolon):
 *   module, teilnehmer, stunden, nicht-zugeteilt, erfolgreich, anwesenheit
 * Optional ?jahr=<id> (sonst aktives Schuljahr) und ?modul=<id> (teilnehmer, anwesenheit).
 * Lehrpersonen dürfen Teilnehmer und Anwesenheit ihrer eigenen Module exportieren,
 * Klassenvorstände die Stunden ihrer Klasse (stunden?klasse=…).
 */
const SCHEDULE = { ONCE: "einmalig", WEEKLY: "wöchentlich", CUSTOM: "individuell" } as Record<string, string>;
const h = minutesToHours;
const pct = (q: number | null) => (q === null ? "" : q);

export async function GET(request: Request, { params }: { params: Promise<{ art: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { art } = await params;
  const url = new URL(request.url);
  const moduleId = url.searchParams.get("modul") ?? undefined;

  try {
    const mod = moduleId ? await getModule(moduleId) : undefined;
    if (moduleId && !mod) return new Response("Modul nicht gefunden", { status: 404 });
    const moduleScoped = (art === "teilnehmer" || art === "anwesenheit") && mod;
    const klasse = url.searchParams.get("klasse") ?? undefined;
    const classScoped = art === "stunden" && klasse && user.role === "TEACHER" && (await headedClasses(user.id)).includes(klasse);
    if (user.role !== "ADMIN" && !(moduleScoped && canManageModule(user, mod)) && !classScoped) throw new AuthorizationError();

    const year = mod ? mod.schoolYear : await yearFromParam(url.searchParams.get("jahr") ?? undefined);
    if (!year) return new Response("Kein Schuljahr", { status: 404 });
    // Angezeigte Nummern: je Semester ab 1, deshalb steht in jeder Liste das Semester daneben
    const numbers = await moduleNumbers(year);
    const nrOf = (id: string): [number, number] => {
      const n = numbers.get(id);
      return n ? [n.semester, n.number] : [0, 0];
    };
    const suffix = mod ? `semester-${nrOf(mod.id).join("-modul-")}` : klasse ? `${year.name}-${klasse}` : year.name;

    let headers: string[];
    let rows: CsvValue[][];
    switch (art) {
      case "module": {
        headers = ["Semester", "Nr.", "Titel", "Lehrperson", "Externer Partner", "Ort", "Beginn", "Ende", "Rhythmus", "Termine", "Stunden", "Min.", "Max.", "Angemeldet", "Kosten (€)"];
        rows = (await listModules(year.id)).map((m) => [
          m.semester, m.number, m.title, m.teacherName, m.partner, m.location, m.startDate, m.endDate, SCHEDULE[m.schedule], m.sessionCount,
          h(m.plannedMinutes), m.minParticipants, m.maxParticipants, m.enrolled, m.costCents == null ? null : m.costCents / 100,
        ]);
        break;
      }
      case "teilnehmer": {
        headers = ["Semester", "Modul-Nr.", "Modul", "Nachname", "Vorname", "Klasse", "E-Mail", "Besucht (h)", "Stattgefunden (h)", "Quote (%)", "Bereich"];
        const stats = await enrollmentStats(year.id, mod ? { moduleId: mod.id } : {});
        const people = await studentMap();
        rows = stats.map((s) => {
          const p = people.get(s.studentId);
          return [...nrOf(s.moduleId), s.title, p?.lastName, p?.firstName, p?.className, p?.email, h(s.presentMinutes), h(s.heldMinutes), pct(s.quota), LIGHT_RANGES[s.light]];
        });
        rows.sort((a, b) => Number(a[0]) - Number(b[0]) || Number(a[1]) - Number(b[1]) || String(a[3]).localeCompare(String(b[3]), "de"));
        break;
      }
      case "stunden":
      case "nicht-zugeteilt": {
        const totals = (await studentTotals(year)).filter((t) => !klasse || t.className === klasse);
        const list = art === "stunden" ? totals : totals.filter((t) => t.insufficient);
        headers = ["Nachname", "Vorname", "Klasse", "E-Mail", "Module", "Gebucht (h)", "Absolviert (h)", "Offen (h)", "Quote (%)", "Bereich"];
        if (art === "nicht-zugeteilt") headers.push("Status");
        rows = list.map((t) => {
          const row: CsvValue[] = [t.lastName, t.firstName, t.className, t.email, t.modules, h(t.plannedMinutes), h(t.completedMinutes), h(t.openMinutes), pct(t.quota), LIGHT_RANGES[t.light]];
          if (art === "nicht-zugeteilt") row.push(t.modules === 0 ? "keinem Modul zugeteilt" : `fehlen ${h(targetMinutes(year.targetHours) - t.plannedMinutes)} h`);
          return row;
        });
        break;
      }
      case "erfolgreich": {
        headers = ["Nachname", "Vorname", "Klasse", "E-Mail", "Semester", "Modul-Nr.", "Modul", "Lehrperson", "Besucht (h)", "Quote (%)"];
        const people = await studentMap();
        rows = (await enrollmentStats(year.id))
          .filter((s) => s.successful)
          .map((s) => {
            const p = people.get(s.studentId);
            return [p?.lastName, p?.firstName, p?.className, p?.email, ...nrOf(s.moduleId), s.title, s.teacherName, h(s.presentMinutes), pct(s.quota)];
          })
          .sort((a, b) => String(a[0]).localeCompare(String(b[0]), "de") || Number(a[4]) - Number(b[4]) || Number(a[5]) - Number(b[5]));
        break;
      }
      case "anwesenheit": {
        headers = ["Semester", "Modul-Nr.", "Modul", "Datum", "Von", "Bis", "Dauer (min)", "Nachname", "Vorname", "Klasse", "Status"];
        const filter = mod ? sql`m.id = ${mod.id}` : sql`m.school_year_id = ${year.id}`;
        const sim = await simulatedSessionSql();
        const data = await (await getDb()).all<{
          moduleId: string; title: string; startsAt: number; duration: number; lastName: string; firstName: string; className: string | null; present: number | null;
        }>(sql`
          SELECT m.id AS moduleId, m.title, s.starts_at AS startsAt, s.duration_minutes AS duration,
                 u.last_name AS lastName, u.first_name AS firstName, u.class_name AS className,
                 CASE WHEN ${sim} THEN NOT ${simulatedAbsentSql("e.student_id", "e.module_id")} ELSE a.present END AS present
          FROM sessions s
          JOIN modules m ON m.id = s.module_id
          JOIN enrollments e ON e.module_id = m.id
          JOIN users u ON u.id = e.student_id
          LEFT JOIN attendances a ON a.session_id = s.id AND a.student_id = u.id AND ${await attendanceVisible()}
          WHERE ${filter} AND s.starts_at <= ${await getNow()}
          ORDER BY m.number, s.starts_at, u.last_name, u.first_name`);
        rows = data.map((r) => {
          const { day, time } = utcToZoned(new Date(r.startsAt));
          return [...nrOf(r.moduleId), r.title, day, time, utcToZoned(new Date(r.startsAt + r.duration * 60000)).time, r.duration, r.lastName, r.firstName, r.className, r.present === null ? "nicht erfasst" : r.present ? "anwesend" : "abwesend"];
        });
        // Stabil: Reihenfolge nach Termin und Name aus der Abfrage bleibt erhalten
        rows.sort((a, b) => Number(a[0]) - Number(b[0]) || Number(a[1]) - Number(b[1]));
        break;
      }
      default:
        return new Response("Unbekannter Export", { status: 404 });
    }
    return csvResponse(`choiceftm-${art}-${suffix}.csv`, toCsv(headers, rows));
  } catch (error) {
    if (error instanceof AuthorizationError) return new Response(error.message, { status: 403 });
    throw error;
  }
}

async function studentMap() {
  const rows = await (await getDb()).all<{ id: string; firstName: string; lastName: string; className: string | null; email: string }>(
    sql`SELECT id, first_name AS firstName, last_name AS lastName, class_name AS className, email FROM users WHERE role = 'STUDENT'`,
  );
  return new Map(rows.map((r) => [r.id, r]));
}
