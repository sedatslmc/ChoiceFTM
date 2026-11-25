/**
 * Passwort-Hashing mit PBKDF2-HMAC-SHA256 über die Web Crypto API.
 *
 * Warum nicht Argon2/bcrypt? Cloudflare Workers erlauben keine nativen Module und
 * im kostenlosen Tarif nur wenige Millisekunden CPU-Zeit pro Anfrage. PBKDF2 ist
 * in Workers nativ implementiert; Workers begrenzen es auf 100 000 Iterationen.
 *
 * Format: pbkdf2_sha256$<iterationen>$<salt base64>$<hash base64>
 * Die Iterationszahl steht im Hash, damit sie später geändert werden kann,
 * ohne bestehende Passwörter ungültig zu machen.
 */
const ALGORITHM = "pbkdf2_sha256";
export const PASSWORD_ITERATIONS = 100_000;
const KEY_LENGTH_BITS = 256;
const SALT_BYTES = 16;

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password.normalize("NFKC")), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    KEY_LENGTH_BITS,
  );
  return new Uint8Array(bits);
}

/** Vergleich in konstanter Zeit. */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function hashPassword(password: string, iterations = PASSWORD_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations);
  return `${ALGORITHM}$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  try {
    const [algorithm, iter, saltB64, hashB64] = stored.split("$");
    const iterations = Number(iter);
    if (algorithm !== ALGORITHM || !Number.isInteger(iterations) || iterations < 1 || iterations > PASSWORD_ITERATIONS)
      return false;
    if (!saltB64 || !hashB64) return false;
    const expected = fromBase64(hashB64);
    const actual = await derive(password, fromBase64(saltB64), iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Gleichbleibende Antwortzeit, auch wenn das Konto nicht existiert (verhindert User-Enumeration).
let dummyHash: Promise<string> | null = null;
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHash ??= hashPassword("choiceftm-dummy-password");
  await verifyPassword(await dummyHash, password);
}
