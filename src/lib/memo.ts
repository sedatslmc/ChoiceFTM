import "server-only";

import { getD1 } from "@/db";
import { demoClockActive, getNow } from "./clock";

/**
 * Zwischenspeicher für teure Auswertungen (Stunden je Schüler, Modulliste usw.).
 *
 * Cloudflare D1 rechnet im Gratis-Tarif nach gelesenen Zeilen ab (5 Mio. pro Tag). Diese
 * Auswertungen lesen jede Anmeldung, jeden Termin und jede Anwesenheit des Schuljahres und
 * würden bei jedem Seitenaufruf neu gerechnet. Stattdessen behält jeder Worker das Ergebnis,
 * solange sich der Datenstand nicht ändert: Datenbank-Trigger zählen `data_version` bei jeder
 * Änderung hoch (drizzle/0018_datenstand.sql), das Nachsehen kostet eine einzige Zeile.
 */
const store = new Map<string, unknown>();
const MAX_ENTRIES = 100;

/** Zeitfenster, in dem zeitabhängige Ergebnisse (z. B. „Termin vorbei“) gleich bleiben dürfen. */
const TIME_BUCKET_MS = 5 * 60 * 1000;

async function dataVersion(): Promise<string | null> {
  try {
    const { db, key } = await getD1();
    const row = await db
      .prepare("SELECT v FROM data_version WHERE id = 1")
      .first<{ v: number }>();
    return row ? `${key}:${row.v}` : null;
  } catch {
    return null; // Tabelle fehlt noch (Migration läuft) oder außerhalb einer Anfrage
  }
}

/**
 * Ergebnis von `compute` für diesen Datenstand. `timed`: hängt das Ergebnis von der Uhrzeit ab,
 * gilt es höchstens 5 Minuten; mit verstellter Demo-Uhr hängt immer alles von der Zeit ab.
 */
export async function memo<T>(
  name: string,
  parts: unknown[],
  compute: () => Promise<T>,
  opts: { timed?: boolean } = {},
): Promise<T> {
  const version = await dataVersion();
  if (!version) return compute();
  const bucket = (t: number) => Math.floor(t / TIME_BUCKET_MS);
  // Demo-Uhr: Sichtbarkeit hängt von Demo-Zeit, simulierte Anwesenheit zusätzlich von echter Zeit ab.
  const time = (await demoClockActive())
    ? [bucket(await getNow()), bucket(Date.now())]
    : opts.timed
      ? [bucket(await getNow())]
      : [];
  const key = JSON.stringify([name, version, time, ...parts]);
  // Nur fertige Ergebnisse teilen: Ein Worker darf nicht auf ein Versprechen einer anderen Anfrage warten.
  if (store.has(key)) return store.get(key) as T;
  const value = await compute();
  store.set(key, value);
  if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value!);
  return value;
}
