/**
 * Einmalcodes per E-Mail: sechs Ziffern, 15 Minuten gültig, höchstens 5 Versuche.
 * Gespeichert wird nur der SHA-256-Hash (mit der Benutzer-ID als Salz).
 */
export const CODE_TTL_MS = 15 * 60 * 1000;
export const CODE_MAX_ATTEMPTS = 5;
/** Frühestens nach dieser Zeit darf ein neuer Code verschickt werden. */
export const CODE_RESEND_MS = 60 * 1000;

export function generateCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return n.toString().padStart(6, "0");
}

export async function hashCode(userId: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${userId}:${code.trim()}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type CodeState = {
  codeHash: string | null;
  codePurpose: string | null;
  codeExpires: number | null;
  codeAttempts: number;
};

export type CodeCheck = "ok" | "wrong" | "expired" | "locked" | "none";

/** Prüft einen eingegebenen Code gegen den gespeicherten Zustand. */
export async function checkCode(userId: string, state: CodeState, purpose: "VERIFY" | "RESET", input: string, now = Date.now()): Promise<CodeCheck> {
  if (!state.codeHash || state.codePurpose !== purpose || !state.codeExpires) return "none";
  if (state.codeExpires < now) return "expired";
  if (state.codeAttempts >= CODE_MAX_ATTEMPTS) return "locked";
  const hash = await hashCode(userId, input.replace(/\s/g, ""));
  let diff = hash.length ^ state.codeHash.length;
  for (let i = 0; i < Math.min(hash.length, state.codeHash.length); i++) diff |= hash.charCodeAt(i) ^ state.codeHash.charCodeAt(i);
  return diff === 0 ? "ok" : "wrong";
}

export const CODE_MESSAGES: Record<Exclude<CodeCheck, "ok">, string> = {
  wrong: "Der Code stimmt nicht.",
  expired: "Der Code ist abgelaufen. Bitte fordere einen neuen an.",
  locked: "Zu viele Fehlversuche. Bitte fordere einen neuen Code an.",
  none: "Bitte fordere zuerst einen Code an.",
};
