import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { MODULE_STATUSES, type ModuleStatus } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { canManageModule, hasPermission, type Permission } from "@/lib/auth/permissions";
import { audit } from "@/lib/audit";
import { csvResponse, toCsv, type CsvValue } from "@/lib/csv";
import { LIGHT_LABELS } from "@/lib/attendance-ui";
import { ENROLLMENT_STATUS_LABELS } from "@/lib/enrollments-ui";
import { MODULE_BLOCK_LABELS, MODULE_KIND_LABELS, MODULE_STATUS_LABELS } from "@/lib/modules-ui";
import { listPassed } from "@/lib/services/completions";
import { listUnderAssigned } from "@/lib/services/enrollments";
import { listStudentHours } from "@/lib/services/hours";
import { moduleReport, summarize } from "@/lib/services/reports";
import { pickSchoolYear } from "@/lib/services/years";
import { formatDate, formatDateTime, minutesToHours } from "@/lib/utils";

export const dynamic = "force-dynamic";

const KINDS: Record<string, Permission> = {
  module: "reports.ownModules",
  anwesenheit: "reports.ownModules",
  teilnehmer: "reports.ownModules",
  schulweit: "reports.schoolWide",
  stunden: "hours.adjust",
  "nicht-zugeteilt": "enrollments.manage",
  abschluesse: "certificates.manage",
};

const h = (minutes: number | string) => minutesToHours(Number(minutes));

/** CSV-Exporte (Kapitel 8 der Spezifikation). Filter kommen aus denselben Parametern wie auf den Seiten. */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { kind } = await params;
  const permission = KINDS[kind];
  if (!permission || !hasPermission(user.role, permission)) return new Response("Nicht gefunden", { status: 404 });

  const sp = new URL(request.url).searchParams;
  const { year } = await pickSchoolYear(sp.get("jahr") ?? undefined);
  if (!year) return new Response("Kein Schuljahr", { status: 404 });
  const className = sp.get("klasse") || undefined;
  const q = sp.get("q") || undefined;
  const reportFilter = {
    supervisorId: user.role === "ADMIN" ? sp.get("betreuer") || undefined : undefined,
    status: MODULE_STATUSES.find((s) => s === sp.get("status")) as ModuleStatus | undefined,
    categoryId: sp.get("kategorie") || undefined,
  };
  const stamp = `${year.name.replace("/", "-")}`;
  let headers: string[] = [];
  let rows: CsvValue[][] = [];
  let filename = `${kind}_${stamp}.csv`;

  switch (kind) {
    case "module": {
      const data = await moduleReport(year, user, reportFilter);
      headers = ["Nr.", "Modul", "Kategorie", "Art", "Block", "Status", "Beginn", "Ende", "Ort", "Termine", "Umfang (h)", "Minimum", "Maximum", "Zugeordnet", "Angemeldet", "Warteliste", "Frei", "Betreuung"];
      rows = data.map((r) => [r.number, r.title, r.category, MODULE_KIND_LABELS[r.kind], MODULE_BLOCK_LABELS[r.block], MODULE_STATUS_LABELS[r.status], r.startDate, r.endDate, r.location, Number(r.sessions), h(r.totalMinutes), r.min, r.max, r.assigned, Number(r.registered), Number(r.waitlisted), r.free, r.supervisors]);
      break;
    }
    case "anwesenheit": {
      const data = await moduleReport(year, user, reportFilter);
      headers = ["Nr.", "Modul", "Termine vorbei", "Termine erfasst", "Anwesend", "Abwesend", "Entschuldigt", "Teilnahmequote (%)", "Ampel", "Besuchte Stunden", "Erfolgskriterium (%)", "Erfolgreich", "Nicht erfolgreich"];
      rows = data.map((r) => [r.number, r.title, Number(r.pastSessions), Number(r.recordedSessions), r.counts.present, r.counts.absent, r.counts.excused, r.quota, LIGHT_LABELS[r.light], h(r.creditedMinutes), r.successMinAttendance, Number(r.passed), Number(r.failed)]);
      break;
    }
    case "schulweit": {
      const data = await moduleReport(year, user, reportFilter);
      const s = summarize(data);
      headers = ["Kennzahl", "Wert"];
      rows = [
        ["Schuljahr", year.name],
        ["Module gesamt", s.modules],
        ["Module offen oder geschlossen", s.activeModules],
        ["Plätze gesamt", s.seats],
        ["Zugeordnete Teilnehmer", s.assigned],
        ["Freie Plätze (offene Module)", s.free],
        ["Module unter Mindestteilnehmerzahl", s.belowMinimum],
        ["Angebotene Stunden (Summe der Module)", h(s.offeredMinutes)],
        ["Besuchte Stunden (alle Schüler)", h(s.creditedMinutes)],
        ["Teilnahmequote (%)", s.quota],
        ["Erfolgreiche Abschlüsse", s.passed],
      ];
      break;
    }
    case "teilnehmer": {
      const moduleId = sp.get("modul") ?? "";
      const db = getDb();
      const mod = await db.query.modules.findFirst({ where: eq(schema.modules.id, moduleId), with: { supervisors: true } });
      if (!mod || !canManageModule(user, mod.supervisors.map((s) => s.userId))) return new Response("Nicht gefunden", { status: 404 });
      const e = schema.enrollments;
      const data = await db
        .select({ firstName: schema.users.firstName, lastName: schema.users.lastName, email: schema.users.email, className: schema.studentProfiles.className, status: e.status, registeredAt: e.registeredAt, waitlistPosition: e.waitlistPosition })
        .from(e)
        .innerJoin(schema.users, eq(schema.users.id, e.studentId))
        .leftJoin(schema.studentProfiles, eq(schema.studentProfiles.userId, e.studentId))
        .where(eq(e.moduleId, moduleId))
        .orderBy(asc(schema.studentProfiles.className), asc(schema.users.lastName), asc(schema.users.firstName));
      headers = ["Nachname", "Vorname", "Klasse", "E-Mail", "Status", "Angemeldet am", "Wartelistenplatz"];
      rows = data.map((r) => [r.lastName, r.firstName, r.className, r.email, ENROLLMENT_STATUS_LABELS[r.status], formatDateTime(r.registeredAt), r.waitlistPosition]);
      filename = `teilnehmer_${mod.number}_${mod.title}.csv`;
      break;
    }
    case "stunden": {
      const data = await listStudentHours(year, { className, q });
      headers = ["Nachname", "Vorname", "Klasse", "E-Mail", "Stundenziel (h)", "Absolviert (h)", "Offen (h)", "Geplant (h)", "Fortschritt (%)"];
      rows = data.map((r) => [r.lastName, r.firstName, r.className, r.email, h(r.targetMinutes), h(r.completedMinutes), h(r.openMinutes), h(r.plannedMinutes), r.percent]);
      break;
    }
    case "nicht-zugeteilt": {
      const data = await listUnderAssigned(year, { className, q });
      headers = ["Nachname", "Vorname", "Klasse", "E-Mail", "Stundenziel (h)", "Zugeordnet (h)", "Fehlt (h)", "Offene Anmeldungen", "Nicht zugeteilt"];
      rows = data.map((r) => [r.lastName, r.firstName, r.className, r.email, h(r.target), h(r.assigned), h(Number(r.target) - Number(r.assigned)), Number(r.pending), Number(r.rejected)]);
      break;
    }
    case "abschluesse": {
      const data = await listPassed({ schoolYearId: year.id, className, moduleId: sp.get("modul") || undefined, q });
      headers = ["Nachname", "Vorname", "Klasse", "Modul-Nr.", "Modul", "Umfang (h)", "Abgeschlossen am", "Zertifikatsnummer"];
      rows = data.map((r) => [r.lastName, r.firstName, r.className, r.moduleNumber, r.title, h(r.totalMinutes), formatDate(r.completedAt), r.serial]);
      break;
    }
  }

  await audit({ actorId: user.id, action: "export.csv", entityType: "Export", entityId: kind, metadata: { year: year.name, rows: rows.length } });
  return csvResponse(filename, toCsv(headers, rows));
}
