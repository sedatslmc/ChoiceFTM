/** Signiertes Login-Cookie: "<userId>.<ablauf ms>.<hmac base64url>" (Web Crypto, läuft in Workers und Node). */
const encoder = new TextEncoder();

async function hmac(data: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, encoder.encode(data)));
  let s = "";
  for (const b of sig) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signLogin(userId: string, expires: number, key: string): Promise<string> {
  return `${userId}.${expires}.${await hmac(`${userId}.${expires}`, key)}`;
}

export async function verifyLogin(value: string, key: string, now = Date.now()): Promise<boolean> {
  const [userId, exp, sig] = value.split(".");
  const expires = Number(exp);
  if (!userId || !sig || !Number.isFinite(expires) || expires < now) return false;
  const expected = await hmac(`${userId}.${expires}`, key);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}
