"use client";

import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "light" | "dark";
import { THEME_COLORS, THEME_KEY } from "./theme-constants";

export { THEME_COLORS, THEME_KEY };

const listeners = new Set<() => void>();

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Apply a preference to <html> and the status-bar colour. */
function apply(pref: ThemePref) {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  const resolved = pref === "system" ? (systemDark() ? "dark" : "light") : pref;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (pref === "system") {
      const media = m.getAttribute("media") ?? "";
      m.setAttribute("content", media.includes("dark") ? THEME_COLORS.dark : THEME_COLORS.light);
    } else {
      m.setAttribute("content", THEME_COLORS[resolved]);
    }
  });
}

export function setTheme(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {}
  apply(pref);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, readPref, () => "system");
}

/** "light" | "dark" actually on screen. */
export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribe,
    () => {
      const p = readPref();
      return p === "system" ? (systemDark() ? "dark" : "light") : p;
    },
    () => "dark",
  );
}
