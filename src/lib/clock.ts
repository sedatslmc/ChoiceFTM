import { cache } from "react";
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
