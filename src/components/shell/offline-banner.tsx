"use client";

import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useOnline } from "@/hooks/use-online";

export function OfflineBanner() {
  const online = useOnline();
  return (
    <AnimatePresence>
      {!online && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="no-print overflow-hidden"
        >
          <div className="mx-4 mb-2 flex items-center justify-center gap-2 rounded-xl bg-amber-500/12 py-2 text-[13px] font-medium text-amber-600 dark:text-amber-400">
            <WifiOff className="size-4" />
            You&apos;re offline — showing saved data
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
