"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { usePathname } from "next/navigation";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const KEY_ANDROID = "vehiq:install-dismissed";
const KEY_IOS = "vehiq:ios-hint-shown";

function get(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function set(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {}
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return ios && !otherBrowser;
}

export function InstallPrompt({ appName }: { appName: string }) {
  const pathname = usePathname();
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [mode, setMode] = useState<"android" | "ios" | null>(null);

  useEffect(() => {
    if (isStandalone()) return;

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      if (!get(KEY_ANDROID)) setMode("android");
    };
    const onInstalled = () => setMode(null);
    window.addEventListener("beforeinstallprompt", onBIP);
    window.addEventListener("appinstalled", onInstalled);

    let t: ReturnType<typeof setTimeout> | undefined;
    if (isIosSafari() && !get(KEY_IOS)) {
      t = setTimeout(() => {
        setMode("ios");
        set(KEY_IOS, "1"); // one-time hint
      }, 1500);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) clearTimeout(t);
    };
  }, []);

  const show = mode !== null && !pathname.startsWith("/scan");

  const dismiss = () => {
    if (mode === "android") set(KEY_ANDROID, String(Date.now()));
    setMode(null);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => null);
    setDeferred(null);
    setMode(null);
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
          className="no-print fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[480px] px-3"
        >
          <div className="glass flex items-center gap-3 rounded-[22px] border border-border p-3 shadow-soft">
            <LogoMark className="size-11 shrink-0" />
            <div className="min-w-0 flex-1">
              {mode === "android" ? (
                <>
                  <p className="text-[15px] font-semibold">Install {appName}</p>
                  <p className="text-[13px] text-muted">Opens full-screen, works offline.</p>
                </>
              ) : (
                <>
                  <p className="text-[15px] font-semibold">Add {appName} to Home Screen</p>
                  <p className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
                    Tap <Share className="inline size-4 text-accent-ink" /> Share, then
                    <SquarePlus className="inline size-4 text-accent-ink" /> Add to Home Screen
                  </p>
                </>
              )}
            </div>
            {mode === "android" && (
              <Button size="sm" onClick={install}>
                <Download className="!size-4" /> Install
              </Button>
            )}
            <button
              onClick={dismiss}
              aria-label="Dismiss"
              className="pressable flex size-10 shrink-0 items-center justify-center rounded-xl text-muted"
            >
              <X className="size-5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
