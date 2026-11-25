/**
 * Einfache Begrenzung fehlgeschlagener Versuche (z. B. Login) im Arbeitsspeicher.
 * Für den Betrieb mit mehreren Server-Instanzen sollte dies durch Redis o. Ä.
 * ersetzt werden (siehe docs/ARCHITEKTUR.md).
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, limit: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) return true;
  return bucket.count < limit;
}

export function registerAttempt(key: string, windowMs: number): void {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    bucket.count += 1;
  }
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  }
}

export function resetAttempts(key: string): void {
  buckets.delete(key);
}
