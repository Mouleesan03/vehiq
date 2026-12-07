"use client";

import { Toaster as Sonner } from "sonner";
import { useResolvedTheme } from "@/lib/theme";

export function Toaster() {
  const theme = useResolvedTheme();
  return (
    <Sonner
      theme={theme}
      position="top-center"
      offset={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      mobileOffset={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      duration={2200}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-border !bg-surface !text-fg !shadow-soft !text-[15px] !font-medium",
          description: "!text-muted",
        },
      }}
    />
  );
}
