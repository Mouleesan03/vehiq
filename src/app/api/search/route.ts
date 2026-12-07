import { NextResponse, type NextRequest } from "next/server";
import { searchVehicles } from "@/lib/vehicles";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  try {
    const results = await searchVehicles(q);
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("search failed", e);
    return NextResponse.json({ error: "Search failed. Please try again." }, { status: 500 });
  }
}
