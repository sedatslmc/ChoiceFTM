import { hash, verify } from "@node-rs/argon2";

// Argon2id mit den von OWASP empfohlenen Parametern (19 MiB, 2 Iterationen).
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Gleichbleibende Antwortzeit, auch wenn das Konto nicht existiert (verhindert User-Enumeration).
let dummyHash: string | null = null;
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHash ??= await hashPassword("choiceftm-dummy-password");
  await verifyPassword(dummyHash, password);
}
