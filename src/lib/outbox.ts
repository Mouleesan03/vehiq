"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { createVehicle, deleteVehicle, updateVehicle, type SaveResult } from "./actions";
import { vehicleInputSchema, type FieldErrors, type VehicleInput } from "./validation";
import { normalizeVehicleNumber, type VehicleDTO } from "./vehicle";
import { readIndex, refreshIndex, upsertIndex } from "./vehicle-index";

/**
 * Offline-first saving. Changes made without internet (or while the server
 * can't be reached) are kept in an "outbox" on the phone and sent, in order,
 * as soon as the connection is back.
 */

export type Op = {
  id: string;
  kind: "create" | "update" | "delete";
  number: string; // normalized number the change is about
  display: string;
  original?: string; // update: number before the change
  input?: VehicleInput;
  vehicle?: VehicleDTO; // the saved details, to show while waiting
  at: number;
};

export type LocalSaveResult = (SaveResult & { local?: false }) | { ok: true; vehicle: VehicleDTO; local: true };

const KEY = "vehiq:outbox";
const listeners = new Set<() => void>();
const EMPTY: Op[] = [];
let cache: Op[] | null = null;
let flushing = false;

function read(): Op[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(v) ? v : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(ops: Op[]) {
  cache = ops;
  try {
    localStorage.setItem(KEY, JSON.stringify(ops));
  } catch {}
  emit();
}

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useOutbox(): Op[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

let syncingSnapshot = false;
export function useSyncing(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => syncingSnapshot,
    () => false,
  );
}

export function clearOutbox() {
  write([]);
}

function enqueue(op: Omit<Op, "id" | "at">) {
  write([...read(), { ...op, id: crypto.randomUUID(), at: Date.now() }]);
  scheduleFlush();
}

/** Same checks as the server, so offline saves fail early with the same messages. */
function parseLocal(input: VehicleInput): { vehicle: VehicleDTO } | { error: SaveResult } {
  const r = vehicleInputSchema.safeParse(input);
  if (!r.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of r.error.issues) {
      const k = issue.path[0] as keyof FieldErrors;
      if (k && !fieldErrors[k]) fieldErrors[k] = issue.message;
    }
    return { error: { ok: false, fieldErrors } };
  }
  return {
    vehicle: {
      vehicleNumber: r.data.vehicleNumber.normalized,
      displayNumber: r.data.vehicleNumber.display,
      customerName: r.data.customerName,
      phone: r.data.phone,
      vehicleType: r.data.vehicleType ?? "BIKE",
      model: r.data.model ?? null,
      notes: r.data.notes ?? null,
    },
  };
}

const canTryServer = () => navigator.onLine && read().length === 0;

/** Create or edit a vehicle: straight to the server when possible, otherwise on the phone. */
export async function saveVehicle(
  mode: "create" | "edit",
  input: VehicleInput,
  originalNumber?: string,
): Promise<LocalSaveResult> {
  const parsed = parseLocal(input);
  if ("error" in parsed) return parsed.error as SaveResult;
  const v = parsed.vehicle;
  const original = originalNumber ? normalizeVehicleNumber(originalNumber) : undefined;

  if (canTryServer()) {
    try {
      const res = mode === "create" ? await createVehicle(input) : await updateVehicle(original!, input);
      if (answered(res) && (res.ok || !res.retry)) return res;
    } catch {
      /* no connection: save on the phone */
    }
  }

  // Duplicate check against what the phone knows.
  if (mode === "create" || v.vehicleNumber !== original) {
    const taken = readIndex()?.some((e) => e.n === v.vehicleNumber);
    if (taken) {
      return {
        ok: false,
        fieldErrors: { vehicleNumber: `${v.displayNumber} is already registered` },
        existing: v.vehicleNumber,
      };
    }
  }

  enqueue({
    kind: mode === "create" ? "create" : "update",
    number: v.vehicleNumber,
    display: v.displayNumber,
    original,
    input,
    vehicle: v,
  });
  return { ok: true, vehicle: v, local: true };
}

/** Delete a vehicle: on the server when possible, otherwise queued. */
export async function removeVehicle(
  vehicleNumber: string,
  displayNumber: string,
): Promise<{ ok: boolean; error?: string; local?: boolean }> {
  const n = normalizeVehicleNumber(vehicleNumber);
  if (canTryServer()) {
    try {
      const res = await deleteVehicle(n);
      if (answered(res) && (res.ok || !res.retry)) return res;
    } catch {}
  }
  enqueue({ kind: "delete", number: n, display: displayNumber });
  return { ok: true, local: true };
}

let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleFlush(ms = 400) {
  clearTimeout(timer);
  timer = setTimeout(() => void flushOutbox(), ms);
}

/** A real answer from the server (not an empty/odd response from a broken connection). */
function answered<T>(r: T): r is NonNullable<T> & { ok: boolean } {
  return !!r && typeof r === "object" && typeof (r as { ok?: unknown }).ok === "boolean";
}

/** Send queued changes in order. Stops at the first connection problem and tries again later. */
export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine || read().length === 0) return;
  flushing = true;
  syncingSnapshot = true;
  emit();
  let sent = 0;
  const failed: string[] = [];
  try {
    for (;;) {
      const op = read()[0];
      if (!op) break;
      let outcome: "done" | "retry" | "drop" = "retry";
      try {
        if (op.kind === "delete") {
          const r = await deleteVehicle(op.number);
          outcome = answered(r) ? (r.ok ? "done" : r.retry ? "retry" : "drop") : "retry";
        } else {
          let r: SaveResult;
          if (op.kind === "create") {
            r = await createVehicle(op.input!);
            // Someone saved the same number meanwhile: the phone's newer details win.
            if (answered(r) && !r.ok && r.existing && !r.retry) r = await updateVehicle(r.existing, op.input!);
          } else {
            r = await updateVehicle(op.original!, op.input!);
            if (answered(r) && !r.ok && r.missing) r = await createVehicle(op.input!);
          }
          if (!answered(r)) outcome = "retry";
          else if (r.ok) {
            upsertIndex(r.vehicle, op.original);
            outcome = "done";
          } else outcome = r.retry ? "retry" : "drop";
        }
      } catch {
        outcome = "retry"; // offline again
      }
      if (outcome === "retry") break;
      if (outcome === "drop") {
        console.warn("outbox: server refused", op);
        failed.push(op.display);
      }
      else sent++;
      write(read().filter((x) => x.id !== op.id));
    }
  } finally {
    flushing = false;
    syncingSnapshot = false;
    emit();
  }
  if (sent) {
    toast.success(sent === 1 ? "1 change synced" : `${sent} changes synced`);
    void refreshIndex(true);
  }
  if (failed.length) toast.error(`Couldn't sync ${failed.join(", ")}. Please check and save again.`);
  if (read().length) scheduleFlush(20_000);
}
