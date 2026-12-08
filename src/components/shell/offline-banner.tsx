"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CloudUpload, Loader2, WifiOff } from "lucide-react";
import { useOnline } from "@/hooks/use-online";
import { flushOutbox, useOutbox, useSyncing } from "@/lib/outbox";

/** Offline / waiting-to-sync banner. Also sends queued changes when the connection is back. */
export function OfflineBanner() {
  const online = useOnline();
  const pending = useOutbox().length;
  const syncing = useSyncing();

  useEffect(() => {
    const kick = () => void flushOutbox();
    const onVisible = () => document.visibilityState === "visible" && kick();
    kick();
    window.addEventListener("online", kick);
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(kick, 30_000);
    return () => {
      window.removeEventListener("online", kick);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, []);

  const changes = pending === 1 ? "1 change" : `${pending} changes`;
  const show = !online || pending > 0;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="no-print overflow-hidden"
        >
          <button
            type="button"
            onClick={() => void flushOutbox()}
            className="mx-4 mb-2 flex w-[calc(100%-2rem)] items-center justify-center gap-2 rounded-xl bg-amber-500/12 px-3 py-2 text-[13px] font-medium text-amber-600 dark:text-amber-400"
          >
            {syncing ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Syncing {changes}…
              </>
            ) : !online ? (
              <>
                <WifiOff className="size-4 shrink-0" />
                {pending ? `Offline — ${changes} saved on this phone` : "Offline — working from this phone"}
              </>
            ) : (
              <>
                <CloudUpload className="size-4" /> {changes} waiting to sync — tap to retry
              </>
            )}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
