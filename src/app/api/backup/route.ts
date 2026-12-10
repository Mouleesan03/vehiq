import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { config } from "@/lib/config";
import { BACKUP_VERSION, type Backup } from "@/lib/backup";
import { VEHICLE_TYPES } from "@/lib/vehicle";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** GET /api/backup -> every bike and service job as one JSON backup. */
export async function GET() {
  const [vehicles, jobs] = await Promise.all([
    db.vehicle.findMany({ orderBy: { createdAt: "asc" } }),
    db.job.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  const backup: Backup = {
    app: "vehiq",
    version: BACKUP_VERSION,
    shop: config.shopName,
    createdAt: new Date().toISOString(),
    vehicles: vehicles.map((v) => ({
      vehicleNumber: v.vehicleNumber,
      displayNumber: v.displayNumber,
      vehicleType: v.vehicleType,
      customerName: v.customerName,
      phone: v.phone,
      model: v.model,
      notes: v.notes,
      createdAt: v.createdAt.toISOString(),
    })),
    jobs: jobs.map((j) => ({
      id: j.id,
      vehicleNumber: j.vehicleNumber,
      work: j.work,
      amount: j.amount,
      km: j.km,
      status: j.status,
      createdAt: j.createdAt.toISOString(),
      readyAt: iso(j.readyAt),
      doneAt: iso(j.doneAt),
    })),
  };
  return NextResponse.json(backup, { headers: { "Cache-Control": "no-store" } });
}

const date = z.coerce.date();
const schema = z.object({
  app: z.literal("vehiq"),
  version: z.number().int().max(BACKUP_VERSION),
  vehicles: z
    .array(
      z.object({
        vehicleNumber: z.string().regex(/^[A-Z0-9]{2,24}$/),
        displayNumber: z.string().min(1).max(32),
        vehicleType: z.enum(VEHICLE_TYPES),
        customerName: z.string().max(80),
        phone: z.string().regex(/^\+\d{8,15}$/),
        model: z.string().max(40).nullable(),
        notes: z.string().max(500).nullable(),
        createdAt: date,
      }),
    )
    .max(100_000),
  jobs: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        vehicleNumber: z.string().regex(/^[A-Z0-9]{2,24}$/),
        work: z.string().min(1).max(500),
        amount: z.number().int().min(0).max(10_000_000).nullable(),
        km: z.number().int().min(0).max(9_999_999).nullable(),
        status: z.enum(["IN_SHOP", "READY", "DONE"]),
        createdAt: date,
        readyAt: date.nullable(),
        doneAt: date.nullable(),
      }),
    )
    .max(500_000),
});

/**
 * POST /api/backup -> restore from a backup file. Only adds what is missing:
 * bikes and jobs already saved are never changed.
 */
export async function POST(req: Request) {
  // Same-site only (the session cookie alone is not enough proof for a write).
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) {
    return NextResponse.json({ error: "Bad origin" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "This is not a Vehiq backup file." }, { status: 400 });
  }
  const r = schema.safeParse(body);
  if (!r.success) {
    return NextResponse.json({ error: "This is not a Vehiq backup file, or it is damaged." }, { status: 400 });
  }
  const { vehicles, jobs } = r.data;
  try {
    const v = await db.vehicle.createMany({ data: vehicles, skipDuplicates: true });
    // Only jobs whose bike is in the records now.
    const numbers = new Set(
      (await db.vehicle.findMany({ select: { vehicleNumber: true } })).map((x) => x.vehicleNumber),
    );
    const j = await db.job.createMany({
      data: jobs.filter((x) => numbers.has(x.vehicleNumber)),
      skipDuplicates: true,
    });
    return NextResponse.json({ addedVehicles: v.count, addedJobs: j.count });
  } catch (e) {
    console.error("restore", e);
    return NextResponse.json({ error: "Couldn't restore. Try again." }, { status: 500 });
  }
}
