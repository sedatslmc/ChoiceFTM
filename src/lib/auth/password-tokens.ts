import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { appUrl } from "@/lib/mail";
import { generateToken, hashToken } from "./tokens";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 Stunde
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 Tage

// Hinweis: Diese Funktionen dürfen NICHT in einer "use server"-Datei liegen,
// sonst wären sie vom Browser aus aufrufbar.

/** Erstellt ein Einmal-Token und gibt den Link zurück. Ältere, unbenutzte Tokens desselben Typs werden ungültig. */
export async function createPasswordToken(userId: string, type: "PASSWORD_RESET" | "INVITATION"): Promise<string> {
  const db = getDb();
  const token = generateToken();
  const ttl = type === "INVITATION" ? INVITATION_TTL_MS : RESET_TOKEN_TTL_MS;
  const t = schema.verificationTokens;
  await db.batch([
    db.delete(t).where(and(eq(t.userId, userId), eq(t.type, type), isNull(t.usedAt))),
    db.insert(t).values({ userId, type, tokenHash: await hashToken(token), expiresAt: new Date(Date.now() + ttl) }),
  ]);
  return await appUrl(`/passwort-zuruecksetzen/${token}`);
}

/** Lädt ein gültiges Token (nicht benutzt, nicht abgelaufen, Konto nicht deaktiviert). */
export async function findValidPasswordToken(token: string) {
  const record = await getDb().query.verificationTokens.findFirst({
    where: eq(schema.verificationTokens.tokenHash, await hashToken(token)),
    with: { user: true },
  });
  if (
    !record ||
    record.usedAt ||
    record.expiresAt.getTime() < Date.now() ||
    record.type === "EMAIL_VERIFICATION" ||
    record.user.status === "INACTIVE"
  ) {
    return null;
  }
  return record;
}
