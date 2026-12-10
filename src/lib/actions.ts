"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { db } from "./db";
import { config } from "./config";
import { SESSION_COOKIE, verifySessionToken } from "./session";
import { toDTO } from "./vehicles";
import { vehicleInputSchema, type FieldErrors, type VehicleInput } from "./validation";
import { normalizeVehicleNumber, type VehicleDTO } from "./vehicle";

export type SaveResult =
  | { ok: true; vehicle: VehicleDTO }
  | {
      ok: false;
      fieldErrors?: FieldErrors;
      formError?: string;
      existing?: string;
      /** Server or connection problem: worth retrying later. */
      retry?: boolean;
      /** The vehicle being edited is gone on the server. */
      missing?: boolean;
    };

async function assertOwner() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) throw new Error("Not signed in");
}

function parse(input: VehicleInput) {
  const r = vehicleInputSchema.safeParse(input);
  if (!r.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of r.error.issues) {
      const k = issue.path[0] as keyof FieldErrors;
      if (k && !fieldErrors[k]) fieldErrors[k] = issue.message;
    }
    return { error: { ok: false as const, fieldErrors } };
  }
  const type =
    r.data.vehicleType && config.enabledVehicleTypes.includes(r.data.vehicleType)
      ? r.data.vehicleType
      : config.defaultVehicleType;
  return {
    data: {
      vehicleNumber: r.data.vehicleNumber.normalized,
      displayNumber: r.data.vehicleNumber.display,
      customerName: r.data.customerName,
      phone: r.data.phone,
      vehicleType: type,
      model: r.data.model ?? null,
      notes: r.data.notes ?? null,
    },
  };
}

function duplicate(display: string, normalized: string): SaveResult {
  return {
    ok: false,
    fieldErrors: { vehicleNumber: `${display} is already registered` },
    existing: normalized,
  };
}

const isPrisma = (e: unknown, code: string) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === code;

export async function createVehicle(input: VehicleInput): Promise<SaveResult> {
  try {
    await assertOwner();
    const p = parse(input);
    if (p.error) return p.error;
    const v = await db.vehicle.create({ data: p.data });
    revalidatePath("/", "layout");
    return { ok: true, vehicle: toDTO(v) };
  } catch (e) {
    const p = parse(input);
    if (p.data && isPrisma(e, "P2002")) return duplicate(p.data.displayNumber, p.data.vehicleNumber);
    console.error("createVehicle", e);
    return { ok: false, formError: "Couldn't save. Check your connection and try again.", retry: true };
  }
}

export async function updateVehicle(originalNumber: string, input: VehicleInput): Promise<SaveResult> {
  const original = normalizeVehicleNumber(originalNumber);
  try {
    await assertOwner();
    const p = parse(input);
    if (p.error) return p.error;
    const v = await db.vehicle.update({ where: { vehicleNumber: original }, data: p.data });
    revalidatePath("/", "layout");
    return { ok: true, vehicle: toDTO(v) };
  } catch (e) {
    const p = parse(input);
    if (p.data && isPrisma(e, "P2002")) return duplicate(p.data.displayNumber, p.data.vehicleNumber);
    if (isPrisma(e, "P2025")) return { ok: false, formError: "This vehicle no longer exists.", missing: true };
    console.error("updateVehicle", e);
    return { ok: false, formError: "Couldn't save. Check your connection and try again.", retry: true };
  }
}

export async function deleteVehicle(vehicleNumber: string): Promise<{ ok: boolean; error?: string; retry?: boolean }> {
  try {
    await assertOwner();
    await db.vehicle.delete({ where: { vehicleNumber: normalizeVehicleNumber(vehicleNumber) } });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    if (isPrisma(e, "P2025")) return { ok: true };
    console.error("deleteVehicle", e);
    return { ok: false, error: "Couldn't delete. Try again.", retry: true };
  }
}
