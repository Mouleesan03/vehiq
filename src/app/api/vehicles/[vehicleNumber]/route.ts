import { NextResponse } from "next/server";
import { getVehicle } from "@/lib/vehicles";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ vehicleNumber: string }> }) {
  const { vehicleNumber } = await params;
  const vehicle = await getVehicle(decodeURIComponent(vehicleNumber));
  if (!vehicle) return NextResponse.json({ vehicle: null }, { status: 404 });
  return NextResponse.json({ vehicle }, { headers: { "Cache-Control": "no-store" } });
}
