import "server-only";
import type { Vehicle } from "@prisma/client";
import { db } from "./db";
import { normalizeVehicleNumber, phoneSearchDigits, withoutProvince, type VehicleDTO } from "./vehicle";

export function toDTO(v: Vehicle): VehicleDTO {
  return {
    vehicleNumber: v.vehicleNumber,
    displayNumber: v.displayNumber,
    vehicleType: v.vehicleType,
    customerName: v.customerName,
    phone: v.phone,
    model: v.model,
    notes: v.notes,
    addedAt: v.createdAt.getTime(),
  };
}

export async function getVehicle(vehicleNumber: string): Promise<VehicleDTO | null> {
  const n = normalizeVehicleNumber(vehicleNumber);
  let v = await db.vehicle.findUnique({ where: { vehicleNumber: n } });
  // Old links and QR stickers still carry the province code ("WPBAB1234" -> "BAB1234").
  const short = normalizeVehicleNumber(withoutProvince(n));
  if (!v && short !== n) v = await db.vehicle.findUnique({ where: { vehicleNumber: short } });
  return v ? toDTO(v) : null;
}

export async function searchVehicles(raw: string): Promise<VehicleDTO[]> {
  const q = raw.trim().slice(0, 40);
  if (!q) return [];

  const num = normalizeVehicleNumber(q);
  const onlyPhoneChars = /^[\d\s+\-()]+$/.test(q);
  const digits = phoneSearchDigits(q);
  const hasLetters = /\p{L}/u.test(q);

  const or: object[] = [];
  if (num) or.push({ vehicleNumber: { contains: num } });
  if (onlyPhoneChars && digits.length >= 2) or.push({ phone: { contains: digits } });
  if (hasLetters && q.length >= 2) {
    or.push({ customerName: { contains: q, mode: "insensitive" } });
    or.push({ model: { contains: q, mode: "insensitive" } });
  }
  if (!or.length) return [];

  const rows = await db.vehicle.findMany({
    where: { OR: or },
    orderBy: { updatedAt: "desc" },
    take: 30,
  });

  // Best matches first: exact plate, then plate prefix, then the rest.
  const rank = (v: Vehicle) =>
    v.vehicleNumber === num ? 0 : v.vehicleNumber.startsWith(num) ? 1 : v.vehicleNumber.includes(num) ? 2 : 3;
  return rows.sort((a, b) => rank(a) - rank(b)).map(toDTO);
}
