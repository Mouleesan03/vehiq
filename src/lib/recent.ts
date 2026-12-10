"use client";

import { useSyncExternalStore } from "react";
import { normalizeVehicleNumber, withoutProvince, type VehicleDTO } from "./vehicle";
import { removeFromIndex, upsertIndex } from "./vehicle-index";

const KEY = "vehiq:recent";
const MAX = 12;
const listeners = new Set<() => void>();
let cache: VehicleDTO[] | null = null;
const EMPTY: VehicleDTO[] = [];

function read(): VehicleDTO[] {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(cache)) cache = [];
    // Province codes were dropped from saved numbers: "WP BAB-1234" -> "BAB-1234".
    cache = cache.map((v) => {
      const d = withoutProvince(v.displayNumber);
      return d === v.displayNumber ? v : { ...v, displayNumber: d, vehicleNumber: normalizeVehicleNumber(d) };
    });
  } catch {
    cache = [];
  }
  return cache!;
}

function write(list: VehicleDTO[]) {
  cache = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  listeners.forEach((l) => l());
}

export function addRecent(v: VehicleDTO) {
  upsertIndex(v);
  write([v, ...read().filter((x) => x.vehicleNumber !== v.vehicleNumber)].slice(0, MAX));
}

/** Replace an entry (e.g. after an edit that may change the number). */
export function updateRecent(oldNumber: string, v: VehicleDTO) {
  upsertIndex(v, oldNumber);
  write([v, ...read().filter((x) => x.vehicleNumber !== oldNumber && x.vehicleNumber !== v.vehicleNumber)].slice(0, MAX));
}

export function removeRecent(vehicleNumber: string) {
  removeFromIndex(vehicleNumber);
  write(read().filter((x) => x.vehicleNumber !== vehicleNumber));
}

export function clearRecent() {
  write([]);
}

export function useRecent(): VehicleDTO[] {
  return useSyncExternalStore(
    (cb) => {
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
    },
    read,
    () => EMPTY,
  );
}
