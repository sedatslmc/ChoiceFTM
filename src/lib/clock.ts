import { cache } from "react";
import { sql, type SQL } from "drizzle-orm";
import { getPresenter } from "./auth/session";
import { utcToZoned } from "./time";

/**
 * „Jetzt“ für alle fachlichen Regeln (Live-Termine, Anmeldefristen, Semester,
 * Zertifikate). Normalerweise die echte Uhrzeit; im Präsentationsmodus eines
 * Administrators um die eingestellte Demo-Zeit verschoben (die Uhr läuft weiter).
 * Sicherheitsrelevantes (Login-Ablauf, Sperren) nutzt immer die echte Zeit.
 */
export const getNow = cache(async (): Promise<number> => {
  try {
    const presenter = await getPresenter();
    return Date.now() + (presenter?.clockOffset ?? 0);
  } catch {
    // Außerhalb einer Anfrage (Tests, Skripte) gibt es keine Cookies.
    return Date.now();
  }
});

/** Heutiger Kalendertag der Schule (YYYY-MM-DD), mit Demo-Uhr. */
export async function schoolToday(): Promise<string> {
  return utcToZoned(new Date(await getNow())).day;
}

/** Ist für diese Anfrage die Demo-Uhr eines Administrators verstellt? */
export const demoClockActive = cache(async (): Promise<boolean> => {
  try {
    return ((await getPresenter())?.clockOffset ?? 0) !== 0;
  } catch {
    return false;
  }
});

/**
 * SQL-Bedingung für Anwesenheits-Zeilen `a` eines Termins `s` (beide Aliase müssen in der
 * Abfrage vorkommen): Es zählt nur echt erfasste Anwesenheit. Ist die Demo-Uhr
 * zurückgedreht (z. B. auf den Schuljahresanfang), zählt Anwesenheit von Terminen,
 * die zur Demo-Zeit noch nicht begonnen haben, nicht mit.
 */
export async function attendanceVisible(alias = "a", session = "s"): Promise<SQL> {
  if (!(await demoClockActive())) return sql.raw(`${alias}.simulated = 0`);
  return sql`${sql.raw(alias)}.simulated = 0 AND ${sql.raw(session)}.starts_at <= ${await getNow()}`;
}

// Simulierte Anwesenheit (Demo-Uhr) ─────────────────────────────────────────

/**
 * Beim Vorspulen der Demo-Uhr gelten Termine, die zwischen echter Zeit und Demo-Zeit zu Ende
 * gegangen sind und noch keine echte Anwesenheit haben, als gehalten: Alle Angemeldeten gelten
 * als anwesend, außer einzelnen (siehe simulatedAbsent). Das wird nur berechnet und nie in die
 * Datenbank geschrieben, damit die Demo-Uhr keine Zeilen-Kontingente von D1 verbraucht.
 */
export const simulationWindow = cache(async (): Promise<{ from: number; to: number } | null> => {
  const now = await getNow();
  const real = Date.now();
  return now > real ? { from: real, to: now } : null;
});

/** Anteil der Anmeldungen (Prozent), die in der Simulation bei einem Modul fehlen. */
const SIMULATED_ABSENT_PERCENT = 8;

/** Pseudozufall 0–99 aus Schüler und Modul (in SQL und TypeScript gleich gerechnet). */
function mixSql(student: string, module: string): string {
  const c = (x: string, k: number) => `coalesce(unicode(substr(${x}, -${k}, 1)), 0)`;
  return `((${c(student, 1)} * 31 + ${c(student, 2)} * 7 + ${c(module, 1)} * 13 + ${c(module, 2)} * 3 + length(${student}) + length(${module})) % 100)`;
}
function mix(student: string, module: string): number {
  const c = (x: string, k: number) => x.charCodeAt(x.length - k) || 0;
  return (c(student, 1) * 31 + c(student, 2) * 7 + c(module, 1) * 13 + c(module, 2) * 3 + student.length + module.length) % 100;
}

/** Fehlt diese Anmeldung bei den simulierten Terminen ihres Moduls? */
export function simulatedAbsent(studentId: string, moduleId: string): boolean {
  return mix(studentId, moduleId) < SIMULATED_ABSENT_PERCENT;
}

/** SQL: Fehlt die Anmeldung (Spalten für Schüler und Modul) bei simulierten Terminen? */
export function simulatedAbsentSql(studentCol: string, moduleCol: string): SQL {
  return sql.raw(`(${mixSql(studentCol, moduleCol)} < ${SIMULATED_ABSENT_PERCENT})`);
}

/** SQL: Gilt der Termin `s` als simuliert gehalten? Ohne verstellte Demo-Uhr immer falsch (0, kostet nichts). */
export async function simulatedSessionSql(session = "s"): Promise<SQL> {
  const w = await simulationWindow();
  if (!w) return sql`0`;
  const end = sql.raw(`(${session}.starts_at + ${session}.duration_minutes * 60000)`);
  return sql`(${end} > ${w.from} AND ${end} <= ${w.to} AND NOT EXISTS (SELECT 1 FROM attendances r WHERE r.session_id = ${sql.raw(session)}.id AND r.simulated = 0))`;
}

/** Wie simulatedSessionSql, für einen einzelnen Termin in TypeScript (hasRealRecords: echte Anwesenheit vorhanden). */
export async function isSimulatedSession(session: { startsAt: number; durationMinutes: number }, hasRealRecords: boolean): Promise<boolean> {
  const w = await simulationWindow();
  if (!w || hasRealRecords) return false;
  const end = session.startsAt + session.durationMinutes * 60000;
  return end > w.from && end <= w.to;
}
