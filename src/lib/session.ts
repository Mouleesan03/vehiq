// Edge-safe (used by middleware): Web Crypto only, no Node APIs.
// Token = base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, SESSION_SECRET))

export const SESSION_COOKIE = "vehiq_session";
/** Readable by the page (not httpOnly): server time (ms) of the last activity. Used to lock cached pages. */
export const ACTIVE_COOKIE = "vehiq_active";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 days absolute
/** Re-sign the session at most this often while the owner is active. */
export const REFRESH_AFTER_MS = 60 * 1000;

/** Idle time before the app locks (AUTO_LOCK_MINUTES, default 30; 0 = never). */
export function autoLockMs(): number {
  const raw = process.env.AUTO_LOCK_MINUTES;
  const m = raw === undefined || raw.trim() === "" ? 30 : Number(raw);
  return Number.isFinite(m) && m > 0 ? Math.round(m * 60 * 1000) : 0;
}

type Payload = { sub: "owner"; iat: number; exp: number; seen: number };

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

export async function createSessionToken(opts: { iat?: number } = {}): Promise<string> {
  const key = hmacKey();
  if (!key) throw new Error("SESSION_SECRET is missing or shorter than 32 characters");
  const now = Math.floor(Date.now() / 1000);
  const iat = opts.iat ?? now;
  const payload: Payload = { sub: "owner", iat, exp: iat + SESSION_MAX_AGE, seen: Date.now() };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key, enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export type SessionStatus =
  | { ok: true; iat: number; seen: number }
  | { ok: false; reason: "none" | "idle" };

export async function readSession(token: string | undefined): Promise<SessionStatus> {
  const key = hmacKey();
  if (!token || !key) return { ok: false, reason: "none" };
  const [body, sig] = token.split(".");
  if (!body || !sig) return { ok: false, reason: "none" };
  try {
    const valid = await crypto.subtle.verify("HMAC", await key, fromB64url(sig), enc.encode(body));
    if (!valid) return { ok: false, reason: "none" };
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Payload;
    if (p.sub !== "owner" || typeof p.exp !== "number" || p.exp <= Date.now() / 1000) {
      return { ok: false, reason: "none" };
    }
    if (typeof p.seen !== "number") return { ok: false, reason: "idle" };
    const idle = autoLockMs();
    if (idle && Date.now() - p.seen > idle) return { ok: false, reason: "idle" };
    return { ok: true, iat: p.iat, seen: p.seen };
  } catch {
    return { ok: false, reason: "none" };
  }
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  return (await readSession(token)).ok;
}

type CookieSpec = {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
};

/** Both cookies for a freshly signed token (session + readable activity stamp). */
export function sessionCookies(token: string): CookieSpec[] {
  const base = { secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: SESSION_MAX_AGE };
  return [
    { name: SESSION_COOKIE, value: token, httpOnly: true, ...base },
    { name: ACTIVE_COOKIE, value: String(Date.now()), httpOnly: false, ...base },
  ];
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login")) return "/";
  return next;
}
