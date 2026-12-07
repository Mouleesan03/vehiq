import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const ok = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (ok) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }

  if (ok) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const url = new URL("/login", req.url);
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except static/PWA assets and the offline fallback.
  matcher: [
    "/((?!_next/static|_next/image|sw\\.js|swe-worker-.*\\.js|manifest\\.webmanifest|icons/|favicon\\.ico|apple-touch-icon\\.png|~offline|robots\\.txt|.*\\.(?:png|svg|jpg|jpeg|webp|ico|woff2?|traineddata(?:\\.gz)?|wasm)$).*)",
  ],
};
