"use client";

import { SKEW_KEY } from "./auto-lock-script";

/**
 * Lets the owner unlock the app with the same PIN while offline.
 * The phone keeps only a salted PBKDF2 hash, saved after a PIN the server accepted.
 */

const KEY = "vehiq:pinv";
const STAGE = "vehiq:pin-stage";
const ITER = 150_000;

const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt.buffer as ArrayBuffer, iterations: ITER },
    key,
    256,
  );
  return hex(bits);
}

/** Called with the PIN just typed; kept aside until the server confirms it. */
export async function stagePin(pin: string) {
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    sessionStorage.setItem(STAGE, JSON.stringify({ s: hex(salt), h: await derive(pin, salt) }));
  } catch {}
}

export function hasStagedPin() {
  try {
    return !!sessionStorage.getItem(STAGE);
  } catch {
    return false;
  }
}

/** The server accepted the login: remember the staged PIN hash for offline unlock. */
export function promoteStagedPin() {
  try {
    const v = sessionStorage.getItem(STAGE);
    if (v) localStorage.setItem(KEY, v);
    sessionStorage.removeItem(STAGE);
  } catch {}
}

export function hasOfflinePin(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export async function verifyOfflinePin(pin: string): Promise<boolean> {
  try {
    const { s, h } = JSON.parse(localStorage.getItem(KEY) || "null") ?? {};
    if (!s || !h) return false;
    return (await derive(pin, unhex(s))) === h;
  } catch {
    return false;
  }
}

export function forgetOfflinePin() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(STAGE);
  } catch {}
}

/** Push the auto-lock timer forward on this phone (used while offline). */
export function markActive() {
  try {
    const skew = Number(localStorage.getItem(SKEW_KEY) || 0);
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `vehiq_active=${Date.now() + skew}; path=/; max-age=${90 * 24 * 3600}; samesite=lax${secure}`;
  } catch {}
}
