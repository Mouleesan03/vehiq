"use client";

import { useEffect } from "react";
import { SKEW_KEY, isLockedNow } from "@/lib/auto-lock-script";
import { hasStagedPin, markActive, promoteStagedPin } from "@/lib/offline-pin";

const PING_EVERY_MS = 60 * 1000;

function lock() {
  const next = encodeURIComponent(location.pathname + location.search);
  location.replace(`/login?locked=1&next=${next}`);
}

/**
 * Locks the app after `idleMs` without use, even if the screen stays open.
 * While the owner is active, pings the server (at most once a minute) so the
 * server-side session stays unlocked too.
 */
export function AutoLock({ idleMs }: { idleMs: number }) {
  useEffect(() => {
    if (!idleMs) return;
    let lastPing = 0;
    let pinging = false;

    const check = () => {
      if (isLockedNow(idleMs)) lock();
    };

    const onActivity = () => {
      const now = Date.now();
      if (!navigator.onLine) {
        // Offline: keep the phone's own lock timer moving while the owner works.
        if (!isLockedNow(idleMs)) markActive();
        return;
      }
      if (pinging || now - lastPing < PING_EVERY_MS) return;
      if (isLockedNow(idleMs)) return lock();
      pinging = true;
      lastPing = now;
      fetch("/api/ping", { cache: "no-store" })
        .then(async (r) => {
          if (r.status === 401) return lock();
          if (!r.ok) return;
          const { now: server } = (await r.json()) as { now: number };
          try {
            localStorage.setItem(SKEW_KEY, String(server - Date.now()));
          } catch {}
        })
        .catch(() => {})
        .finally(() => {
          pinging = false;
        });
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    const opts = { passive: true, capture: true } as const;
    const events = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, onActivity, opts));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    const timer = setInterval(check, 15 * 1000);
    check();

    // Just signed in: once the server confirms the session, keep the PIN hash for offline unlock.
    if (hasStagedPin() && navigator.onLine) {
      fetch("/api/ping", { cache: "no-store" })
        .then((r) => r.ok && promoteStagedPin())
        .catch(() => {});
    }

    return () => {
      events.forEach((e) => window.removeEventListener(e, onActivity, opts));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
  }, [idleMs]);

  return null;
}
