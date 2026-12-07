import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Keeps the auto-lock timer alive while the owner is using the app (middleware refreshes the session). */
export function GET() {
  return NextResponse.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
