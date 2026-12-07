// Edge-safe (used by middleware): Web Crypto only, no Node APIs.
// Token = base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, SESSION_SECRET))

export const SESSION_COOKIE = "vehiq_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 days

type Payload = { sub: "owner"; iat: number; exp: number };

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keyCache: { secret: string; key: Promise<CryptoKey> } | null = null;

function hmacKey(): Promise<CryptoKey> | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  if (keyCache?.secret !== secret) {
    keyCache = {
      secret,
      key: crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
        "sign",
        "verify",
      ]),
    };
  }
  return keyCache.key;
}

export function sessionConfigured(): boolean {
  return hmacKey() !== null;
}

export async function createSessionToken(): Promise<string> {
  const key = hmacKey();
  if (!key) throw new Error("SESSION_SECRET is missing or shorter than 32 characters");
  const now = Math.floor(Date.now() / 1000);
  const payload: Payload = { sub: "owner", iat: now, exp: now + SESSION_MAX_AGE };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key, enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const key = hmacKey();
  if (!token || !key) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  try {
    const ok = await crypto.subtle.verify("HMAC", await key, fromB64url(sig), enc.encode(body));
    if (!ok) return false;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Payload;
    return p.sub === "owner" && typeof p.exp === "number" && p.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login")) return "/";
  return next;
}
