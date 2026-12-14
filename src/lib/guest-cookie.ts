/**
 * Cookie des Gastzugangs. Enthält ein signiertes Login (wie cftm_login), aber für
 * ein Konto der Testumgebung. Solange es gesetzt ist, liest und schreibt die App
 * nur in der Testdatenbank (siehe src/db/index.ts). Das echte Login-Cookie bleibt
 * daneben unangetastet.
 */
export const GUEST_COOKIE = "cftm_gast";
/** Gäste bleiben höchstens so lange angemeldet. */
export const GUEST_MAX_AGE_S = 60 * 60 * 6;
