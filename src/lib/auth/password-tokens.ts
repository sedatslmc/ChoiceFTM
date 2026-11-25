import "server-only";

import { db } from "@/lib/db";
import { appUrl } from "@/lib/mail";
import { generateToken, hashToken } from "./tokens";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 Stunde
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 Tage

// Hinweis: Diese Funktion darf NICHT in einer "use server"-Datei liegen,
// sonst wäre sie vom Browser aus aufrufbar.
/** Erstellt ein Einmal-Token und gibt den Link zurück. */
export async function createPasswordToken(
  userId: string,
  type: "PASSWORD_RESET" | "INVITATION",
): Promise<string> {
  const token = generateToken();
  const ttl = type === "INVITATION" ? INVITATION_TTL_MS : RESET_TOKEN_TTL_MS;
  // Ältere, unbenutzte Tokens desselben Typs werden ungültig.
  await db.verificationToken.deleteMany({ where: { userId, type, usedAt: null } });
  await db.verificationToken.create({
    data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttl) },
  });
  return appUrl(`/passwort-zuruecksetzen/${token}`);
}

