"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { BarChart3, Plus, ScanLine, Search } from "lucide-react";
import { useKeyboard } from "@/hooks/use-keyboard";
import { cn, haptic } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Search", icon: Search, match: (p: string) => p === "/" || p.startsWith("/v/") },
  { href: "/scan", label: "Scan", icon: ScanLine, match: (p: string) => p.startsWith("/scan") },
  { href: "/add", label: "Add", icon: Plus, match: (p: string) => p.startsWith("/add") },
  { href: "/report", label: "Report", icon: BarChart3, match: (p: string) => p.startsWith("/report") },
];

export function TabBar() {
  const pathname = usePathname();
  const { open } = useKeyboard();
  const onScan = pathname.startsWith("/scan");

  return (
    <nav
      aria-label="Main"
      className={cn(
        "no-print fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-[transform,opacity] duration-200",
        open && "pointer-events-none translate-y-full opacity-0",
      )}
    >
      <div
        className={cn(
          "glass flex h-16 items-stretch rounded-[22px] border border-border p-1.5 shadow-soft",
          onScan && "border-white/10 bg-black/40 text-white",
        )}
      >
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              onClick={() => haptic()}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium",
                active ? "text-accent-ink" : onScan ? "text-white/70" : "text-muted",
              )}
            >
              {active && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-0 rounded-2xl bg-accent-soft"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <Icon className="relative size-[22px]" strokeWidth={active ? 2.4 : 2} />
              <span className="relative">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
