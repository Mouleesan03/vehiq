import "server-only";
import type { Job, Vehicle } from "@prisma/client";
import { db } from "./db";
import { normalizeVehicleNumber } from "./vehicle";
import type { JobDTO, OpenJobDTO } from "./job";

export function jobDTO(j: Job): JobDTO {
  return {
    id: j.id,
    vehicleNumber: j.vehicleNumber,
    work: j.work,
    amount: j.amount,
    km: j.km,
    status: j.status,
    createdAt: j.createdAt.getTime(),
    readyAt: j.readyAt?.getTime() ?? null,
    doneAt: j.doneAt?.getTime() ?? null,
  };
}

export async function jobsForVehicle(vehicleNumber: string): Promise<JobDTO[]> {
  const rows = await db.job.findMany({
    where: { vehicleNumber: normalizeVehicleNumber(vehicleNumber) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(jobDTO);
}

export async function openJobs(): Promise<OpenJobDTO[]> {
  const rows = await db.job.findMany({
    where: { status: { in: ["IN_SHOP", "READY"] } },
    orderBy: { createdAt: "asc" },
    include: { vehicle: true },
    take: 200,
  });
  return rows.map((j: Job & { vehicle: Vehicle }) => ({
    ...jobDTO(j),
    displayNumber: j.vehicle.displayNumber,
    customerName: j.vehicle.customerName,
    phone: j.vehicle.phone,
    model: j.vehicle.model,
  }));
}
