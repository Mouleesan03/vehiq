"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { JobDTO, OpenJobDTO } from "./job";
import { normalizeVehicleNumber } from "./vehicle";

/**
 * Jobs kept on the phone (localStorage) so the bike page and the "In shop" list
 * show at once, then refresh from the server in the background.
 */
const OPEN_KEY = "open";
const PREFIX = "vehiq:jobs:";
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function read<T>(key: string): T | null {
  if (cache.has(key)) return cache.get(key) as T;
  let v: T | null = null;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    v = raw ? (JSON.parse(raw) as T) : null;
  } catch {}
  cache.set(key, v);
  return v;
}

function write<T>(key: string, v: T) {
  cache.set(key, v);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(v));
  } catch {}
  emit();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

async function load(key: string, url: string) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return;
    const { jobs } = await r.json();
    write(key, jobs);
  } catch {}
}

export const refreshOpenJobs = () => load(OPEN_KEY, "/api/jobs");
const refreshVehicleJobs = (n: string) => load(`v:${n}`, `/api/jobs?vehicle=${encodeURIComponent(n)}`);

/** Bikes in the shop now (working or ready). null until known. */
export function useOpenJobs(): OpenJobDTO[] | null {
  const jobs = useSyncExternalStore(
    subscribe,
    () => read<OpenJobDTO[]>(OPEN_KEY),
    () => null,
  );
  useEffect(() => {
    void refreshOpenJobs();
    const onShow = () => document.visibilityState === "visible" && void refreshOpenJobs();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
    };
  }, []);
  return jobs;
}

/** One bike's jobs, newest first. null until known. */
export function useVehicleJobs(vehicleNumber: string): JobDTO[] | null {
  const n = normalizeVehicleNumber(vehicleNumber);
  const jobs = useSyncExternalStore(
    subscribe,
    () => read<JobDTO[]>(`v:${n}`),
    () => null,
  );
  useEffect(() => {
    void refreshVehicleJobs(n);
  }, [n]);
  return jobs;
}

/** Put a saved job into the phone's lists right away (and refresh "In shop"). */
export function putJob(job: JobDTO) {
  const key = `v:${job.vehicleNumber}`;
  const list = read<JobDTO[]>(key) ?? [];
  const next = list.some((j) => j.id === job.id) ? list.map((j) => (j.id === job.id ? job : j)) : [job, ...list];
  write(key, next.sort((a, b) => b.createdAt - a.createdAt));
  const open = read<OpenJobDTO[]>(OPEN_KEY);
  if (open) {
    const found = open.find((j) => j.id === job.id);
    if (found) {
      write(
        OPEN_KEY,
        job.status === "DONE" ? open.filter((j) => j.id !== job.id) : open.map((j) => (j.id === job.id ? { ...j, ...job } : j)),
      );
    }
  }
  void refreshOpenJobs();
}

export function dropJob(job: JobDTO) {
  const key = `v:${job.vehicleNumber}`;
  write(key, (read<JobDTO[]>(key) ?? []).filter((j) => j.id !== job.id));
  const open = read<OpenJobDTO[]>(OPEN_KEY);
  if (open) write(OPEN_KEY, open.filter((j) => j.id !== job.id));
  void refreshOpenJobs();
}
