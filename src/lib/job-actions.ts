"use server";

import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { SESSION_COOKIE, verifySessionToken } from "./session";
import { jobDTO } from "./jobs";
import { parseWhole, type JobDTO, type JobInput, type JobStatus } from "./job";
import { normalizeVehicleNumber } from "./vehicle";

export type JobResult =
  | { ok: true; job: JobDTO }
  | { ok: false; error: string; field?: "work" | "amount" | "km" };

const NET_ERROR = "Couldn't save. Check your internet and try again.";

async function assertOwner() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) throw new Error("Not signed in");
}

function parse(input: JobInput) {
  const work = input.work.trim().replace(/[ \t]+/g, " ").slice(0, 500);
  if (!work) return { error: { ok: false as const, error: "Write the work or complaint", field: "work" as const } };
  const amount = parseWhole(input.amount, 10_000_000);
  if (amount === "invalid") return { error: { ok: false as const, error: "Enter the amount in rupees", field: "amount" as const } };
  const km = parseWhole(input.km, 9_999_999);
  if (km === "invalid") return { error: { ok: false as const, error: "Enter the km reading", field: "km" as const } };
  return { data: { work, amount, km } };
}

export async function createJob(vehicleNumber: string, input: JobInput): Promise<JobResult> {
  try {
    await assertOwner();
    const p = parse(input);
    if (p.error) return p.error;
    const job = await db.job.create({
      data: { ...p.data, vehicleNumber: normalizeVehicleNumber(vehicleNumber) },
    });
    return { ok: true, job: jobDTO(job) };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003")
      return { ok: false, error: "This bike is not saved yet. Try again after it syncs." };
    console.error("createJob", e);
    return { ok: false, error: NET_ERROR };
  }
}

export async function updateJob(id: string, input: JobInput): Promise<JobResult> {
  try {
    await assertOwner();
    const p = parse(input);
    if (p.error) return p.error;
    const job = await db.job.update({ where: { id }, data: p.data });
    return { ok: true, job: jobDTO(job) };
  } catch (e) {
    console.error("updateJob", e);
    return { ok: false, error: NET_ERROR };
  }
}

export async function setJobStatus(id: string, status: JobStatus, amount?: string): Promise<JobResult> {
  try {
    await assertOwner();
    const now = new Date();
    const data: Prisma.JobUpdateInput = { status };
    if (status === "READY") data.readyAt = now;
    if (status === "DONE") data.doneAt = now;
    if (status === "IN_SHOP") {
      data.readyAt = null;
      data.doneAt = null;
    }
    if (amount !== undefined) {
      const a = parseWhole(amount, 10_000_000);
      if (a === "invalid") return { ok: false, error: "Enter the amount in rupees", field: "amount" };
      data.amount = a;
    }
    const job = await db.job.update({ where: { id }, data });
    return { ok: true, job: jobDTO(job) };
  } catch (e) {
    console.error("setJobStatus", e);
    return { ok: false, error: NET_ERROR };
  }
}

export async function deleteJob(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await assertOwner();
    await db.job.deleteMany({ where: { id } });
    return { ok: true };
  } catch (e) {
    console.error("deleteJob", e);
    return { ok: false, error: "Couldn't delete. Try again." };
  }
}
