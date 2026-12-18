import { cache } from "react";
import { eq, sql, type SQL } from "drizzle-orm";
import { schema } from "@/db";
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
 * SQL-Bedingung für Anwesenheits-Zeilen mit dem Alias `alias`: Beim Vorspulen der
 * Demo-Uhr simulierte Anwesenheit zählt nur, solange die Demo-Uhr verstellt ist.
 * Alle anderen sehen ausschließlich echt erfasste Anwesenheit. Ist die Demo-Uhr
 * zurückgedreht (z. B. auf den Schuljahresanfang), zählt Anwesenheit von Terminen,
 * die zur Demo-Zeit noch nicht begonnen haben, nicht mit.
 */
export async function attendanceVisible(alias = "a"): Promise<SQL> {
  if (!(await demoClockActive())) return sql.raw(`${alias}.simulated = 0`);
  return sql`${sql.raw(alias)}.session_id IN (SELECT id FROM sessions WHERE starts_at <= ${await getNow()})`;
}

/** Wie attendanceVisible(), für Abfragen mit dem Query-Builder (undefined = keine Einschränkung). */
export async function attendanceVisibleWhere(): Promise<SQL | undefined> {
  if (!(await demoClockActive())) return eq(schema.attendances.simulated, false);
  return sql`${schema.attendances.sessionId} IN (SELECT id FROM sessions WHERE starts_at <= ${await getNow()})`;
}
