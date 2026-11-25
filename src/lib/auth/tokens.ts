import { createHash, randomBytes } from "node:crypto";

/** Erzeugt ein zufälliges, URL-sicheres Token (256 Bit). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** In der Datenbank wird nur der SHA-256-Hash eines Tokens gespeichert. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
