import { getTableName, sql, type Column } from "drizzle-orm";

/**
 * Voll qualifizierte Spaltenreferenz ("tabelle"."spalte").
 *
 * Drizzle lässt den Tabellennamen in Select-Feldern weg, solange die Abfrage
 * keinen Join hat. In einer korrelierten Unterabfrage würde `"id"` dann auf die
 * innere Tabelle zeigen. Äußere Spalten in Unterabfragen immer hiermit angeben.
 */
export const col = (c: Column) => sql.raw(`"${getTableName(c.table)}"."${c.name}"`);
