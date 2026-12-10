"use client";

import { useEffect, useSyncExternalStore } from "react";
import { normalizeVehicleNumber, phoneSearchDigits, type VehicleDTO, type VehicleTypeValue } from "./vehicle";

/**
 * Every saved vehicle, kept on the phone so search and the scanner answer
 * instantly (no request per keystroke). Shown from localStorage at once,
 * then refreshed from the server in the background.
 */

/** n number, d display, c customer, p phone, t type, a added (ms since epoch). */
export type IndexEntry = { n: string; d: string; c: string; p: string; t: VehicleTypeValue; m?: string; o?: string; a?: number };

const KEY = "vehiq:index";
const REFRESH_MS = 15_000;
const listeners = new Set<() => void>();
let cache: IndexEntry[] | null | undefined; // undefined = not read yet, null = nothing stored
let lastFetch = 0;
let inflight: Promise<void> | null = null;

export function readIndex(): IndexEntry[] | null {
  return read();
}

function read(): IndexEntry[] | null {
  if (cache !== undefined) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    cache = Array.isArray(parsed) ? parsed : null;
  } catch {
    cache = null;
  }
  return cache;
}

function write(list: IndexEntry[] | null) {
  cache = list;
  try {
    if (list) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function refreshIndex(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - lastFetch < REFRESH_MS && read()) return Promise.resolve();
  inflight = fetch("/api/plates", { cache: "no-store" })
    .then(async (r) => {
      if (r.status === 401) return; // locked; the page itself sends the owner to the PIN screen
      if (!r.ok) throw new Error();
      const { plates } = (await r.json()) as { plates: IndexEntry[] };
      lastFetch = Date.now();
      write(withPending(plates));
    })
    .catch(() => {
      /* offline: keep what we have */
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Changes still waiting in the outbox stay visible after a refresh from the server. */
function withPending(list: IndexEntry[]): IndexEntry[] {
  let ops: { kind: string; number: string; original?: string; vehicle?: VehicleDTO; at?: number }[] = [];
  try {
    ops = JSON.parse(localStorage.getItem("vehiq:outbox") || "[]");
  } catch {}
  for (const op of ops) {
    if (op.kind === "delete") list = list.filter((e) => e.n !== op.number);
    else if (op.vehicle) {
      const prev = list.find((x) => x.n === (op.original ?? op.number));
      const e = { ...toEntry(op.vehicle), a: prev?.a ?? op.at };
      list = [e, ...list.filter((x) => x.n !== e.n && x.n !== op.original)];
    }
  }
  return list;
}

export const toEntry = (v: VehicleDTO): IndexEntry => ({
  n: v.vehicleNumber,
  d: v.displayNumber,
  c: v.customerName,
  p: v.phone,
  t: v.vehicleType,
  m: v.model || undefined,
  o: v.notes || undefined,
});

export const toDTO = (e: IndexEntry): VehicleDTO => ({
  vehicleNumber: e.n,
  displayNumber: e.d,
  customerName: e.c,
  phone: e.p,
  vehicleType: e.t,
  model: e.m ?? null,
  notes: e.o ?? null,
  addedAt: e.a,
});

/** Add or replace one vehicle (after viewing, adding or editing it). */
export function upsertIndex(v: VehicleDTO, oldNumber?: string) {
  const list = read();
  if (!list) return;
  const prev = list.find((x) => x.n === (oldNumber ?? v.vehicleNumber) || x.n === v.vehicleNumber);
  const e = { ...toEntry(v), a: prev?.a ?? Date.now() };
  write([e, ...list.filter((x) => x.n !== e.n && x.n !== oldNumber)]);
}

export function removeFromIndex(vehicleNumber: string) {
  const list = read();
  if (list) write(list.filter((x) => x.n !== vehicleNumber));
}

export function clearIndex() {
  lastFetch = 0;
  write(null);
}

/** The index (null until the first load on this phone), refreshed on mount. */
export function useVehicleIndex(): IndexEntry[] | null {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => null,
  );
  useEffect(() => {
    refreshIndex();
  }, []);
  return list;
}

/**
 * Instant search from the first letter. Plate and name/phone starts rank first,
 * then "contains" matches.
 */
export function searchIndex(list: IndexEntry[], raw: string, limit = 40): VehicleDTO[] {
  const q = raw.trim().toLowerCase();
  if (!q) return [];
  const num = normalizeVehicleNumber(raw);
  const digitsOnly = /^[\d\s+\-()]+$/.test(raw.trim());
  const digits = digitsOnly ? phoneSearchDigits(raw) : "";

  const scored: { e: IndexEntry; s: number }[] = [];
  for (const e of list) {
    let s = 99;
    if (num) {
      if (e.n === num) s = 0;
      else if (e.n.startsWith(num)) s = 1;
      // "BAB12" should find "WP BAB-1234": skip the province code.
      else if (/^[A-Z]{2}/.test(e.n) && e.n.slice(2).startsWith(num)) s = 2;
      else if (e.n.includes(num)) s = 5;
    }
    if (digits) {
      const p = phoneSearchDigits(e.p);
      if (p.startsWith(digits)) s = Math.min(s, 3);
      else if (digits.length >= 3 && p.includes(digits)) s = Math.min(s, 6);
    }
    if (q.length >= 2 && e.m?.toLowerCase().includes(q)) s = Math.min(s, 6);
    const name = e.c.toLowerCase();
    if (name.startsWith(q)) s = Math.min(s, 3);
    else if (name.includes(" " + q)) s = Math.min(s, 4);
    else if (q.length >= 2 && name.includes(q)) s = Math.min(s, 7);
    if (s < 99) scored.push({ e, s });
  }
  scored.sort((a, b) => a.s - b.s || a.e.d.localeCompare(b.e.d));
  return scored.slice(0, limit).map((x) => toDTO(x.e));
}

const DEFAULT_MODELS = [
  "Honda Dio",
  "TVS Scooty Pep",
  "Bajaj Pulsar",
  "Bajaj CT 100",
  "Bajaj Platina",
  "Bajaj Discover",
  "Honda Hornet",
  "Honda CB Shine",
  "Honda Activa",
  "Yamaha FZ",
  "Yamaha Ray ZR",
  "Yamaha Fascino",
  "TVS Apache",
  "TVS Ntorq",
  "TVS Wego",
  "TVS Metro",
  "Hero Pleasure",
  "Hero Splendor",
  "Hero Maestro",
  "Suzuki Gixxer",
];

/** Models for the picker: the shop's own (most used first), then common ones. */
export function modelSuggestions(list: IndexEntry[] | null): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const e of list ?? []) {
    if (!e.m) continue;
    const k = e.m.toLowerCase();
    const c = counts.get(k);
    if (c) c.n++;
    else counts.set(k, { name: e.m, n: 1 });
  }
  const own = [...counts.values()].sort((a, b) => b.n - a.n).map((c) => c.name);
  const seen = new Set(own.map((m) => m.toLowerCase()));
  return [...own, ...DEFAULT_MODELS.filter((m) => !seen.has(m.toLowerCase()))];
}
