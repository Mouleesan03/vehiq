import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Compact list of every saved vehicle, used by the scanner to match what the
 * camera reads against the shop's own records (on the phone, no request per frame).
 */
export async function GET() {
  try {
    const rows = await db.vehicle.findMany({
      select: { vehicleNumber: true, displayNumber: true, customerName: true, phone: true, vehicleType: true, model: true, notes: true, createdAt: true },
      orderBy: { updatedAt: "desc" },
      take: 20000,
    });
    return NextResponse.json(
      { plates: rows.map((r) => ({ n: r.vehicleNumber, d: r.displayNumber, c: r.customerName, p: r.phone, t: r.vehicleType, m: r.model ?? undefined, o: r.notes ?? undefined, a: r.createdAt.getTime() })) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("plates index failed", e);
    return NextResponse.json({ error: "Couldn't load vehicles" }, { status: 500 });
  }
}
