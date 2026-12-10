import { NextResponse } from "next/server";
import { jobsForVehicle, openJobs } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/** GET /api/jobs?vehicle=BAB1234 -> that bike's jobs. GET /api/jobs -> bikes in the shop now. */
export async function GET(req: Request) {
  const vehicle = new URL(req.url).searchParams.get("vehicle");
  const jobs = vehicle ? await jobsForVehicle(vehicle) : await openJobs();
  return NextResponse.json({ jobs }, { headers: { "Cache-Control": "no-store" } });
}
