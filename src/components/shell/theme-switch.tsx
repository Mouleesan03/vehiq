"use client";

import { motion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { setTheme, useThemePref, type ThemePref } from "@/lib/theme";
import { cn, haptic } from "@/lib/utils";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Auto", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

export function ThemeSwitch() {
  const pref = useThemePref();
  return (
    <div>
      <p className="mb-2 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">Appearance</p>
      <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
        {OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = pref === value;
          return (
            <button
              key={value}
              role="radio"
              aria-checked={active}
              onClick={() => {
                haptic();
                setTheme(value);
              }}
              className={cn(
                "pressable relative flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-medium",
                active ? "text-fg" : "text-muted",
              )}
            >
              {active && (
                <motion.span
                  layoutId="theme-pill"
                  className="absolute inset-0 rounded-xl bg-surface shadow-soft"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <Icon className="relative size-[18px]" />
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
