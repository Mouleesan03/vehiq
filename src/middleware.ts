import { NextResponse, type NextRequest } from "next/server";
import {
  ACTIVE_COOKIE,
  REFRESH_AFTER_MS,
  SESSION_COOKIE,
  createSessionToken,
  readSession,
  sessionCookies,
} from "@/lib/session";

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    // The page locked itself (idle on the phone): end the server session too,
    // so the PIN is really required and the two can never bounce back and forth.
    // (GET only: the PIN form posts back to this same URL and must be able to set the new session.)
    if (req.method === "GET" && req.nextUrl.searchParams.get("locked") === "1") {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      res.cookies.delete(ACTIVE_COOKIE);
      return res;
    }
    if (session.ok) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  if (session.ok) {
    const res = NextResponse.next();
    // Sliding idle timer: every request while active pushes the auto-lock back.
    if (Date.now() - session.seen > REFRESH_AFTER_MS) {
      const token = await createSessionToken({ iat: session.iat });
      for (const c of sessionCookies(token, session.iat)) res.cookies.set(c);
    }
    return res;
  }

  const locked = session.reason === "idle";
  let res: NextResponse;
  if (pathname.startsWith("/api/")) {
    res = NextResponse.json({ error: locked ? "Locked" : "Not signed in", locked }, { status: 401 });
  } else {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    if (locked) url.searchParams.set("locked", "1");
    res = NextResponse.redirect(url);
  }
  if (locked) {
    res.cookies.delete(SESSION_COOKIE);
    res.cookies.delete(ACTIVE_COOKIE);
  }
  return res;
}

export const config = {
  // Everything except static/PWA assets and the offline fallback.
  matcher: [
    "/((?!_next/static|_next/image|sw\\.js|swe-worker-.*\\.js|manifest\\.webmanifest|icons/|favicon\\.ico|apple-touch-icon\\.png|~offline|robots\\.txt|.*\\.(?:png|svg|jpg|jpeg|webp|ico|woff2?|traineddata(?:\\.gz)?|wasm)$).*)",
  ],
};
