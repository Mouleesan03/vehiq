"use client";

import { useEffect, useState } from "react";
import type { Backup } from "./backup";

/**
 * A full copy of the records (bikes + service jobs) kept inside the app on this phone
 * (IndexedDB). Refreshed automatically once a day while online, so a backup file can be
 * saved even with no internet.
 */
const DB = "vehiq-backup";
const STORE = "kv";
const KEY = "latest";
const EVENT = "vehiq:backup";
const EVERY_MS = 12 * 3600 * 1000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req.result as T);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

export async function readPhoneBackup(): Promise<Backup | null> {
  try {
    return ((await tx<Backup | undefined>("readonly", (s) => s.get(KEY))) ?? null) as Backup | null;
  } catch {
    return null;
  }
}

/** Fetch a fresh copy from the server and keep it on the phone. */
export async function refreshPhoneBackup(): Promise<Backup | null> {
  if (!navigator.onLine) return null;
  const r = await fetch("/api/backup", { cache: "no-store" });
  if (!r.ok) return null;
  const backup = (await r.json()) as Backup;
  await tx("readwrite", (s) => s.put(backup, KEY));
  window.dispatchEvent(new Event(EVENT));
  return backup;
}

export async function clearPhoneBackup() {
  try {
    await tx("readwrite", (s) => s.delete(KEY));
  } catch {}
}

/** Runs quietly after the app opens: refresh the phone copy if it is older than 12 hours. */
export async function autoBackup() {
  try {
    const last = await readPhoneBackup();
    if (last && Date.now() - new Date(last.createdAt).getTime() < EVERY_MS) return;
    await refreshPhoneBackup();
  } catch {}
}

/** Save the backup as a file in the phone's Downloads. */
export function downloadBackup(b: Backup) {
  const day = new Date(b.createdAt).toLocaleDateString("en-CA");
  const blob = new Blob([JSON.stringify(b)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vehiq-backup-${day}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function usePhoneBackup(): { backup: Backup | null; loaded: boolean } {
  const [state, setState] = useState<{ backup: Backup | null; loaded: boolean }>({ backup: null, loaded: false });
  useEffect(() => {
    let alive = true;
    const load = () => readPhoneBackup().then((backup) => alive && setState({ backup, loaded: true }));
    void load();
    window.addEventListener(EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, load);
    };
  }, []);
  return state;
}
