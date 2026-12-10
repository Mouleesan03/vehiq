"use client";

import Link from "next/link";
import { useState } from "react";
import { animate, motion, useMotionValue } from "framer-motion";
import { Phone, Trash2 } from "lucide-react";
import { formatPhone, type VehicleDTO } from "@/lib/vehicle";
import { haptic } from "@/lib/utils";
import { NameTag } from "./contact-list";
import { TypeIcon } from "./type-icon";

export function VehicleCard({ v, pending }: { v: VehicleDTO; pending?: boolean }) {
  return (
    <div className="flex items-center rounded-2xl border border-border bg-surface shadow-soft">
      <Link
        href={`/v/${encodeURIComponent(v.vehicleNumber)}`}
        prefetch={false}
        onClick={() => haptic()}
        draggable={false}
        className="pressable flex min-w-0 flex-1 items-center gap-3 py-4 pl-4"
      >
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
          <TypeIcon type={v.vehicleType} className="size-[22px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2 font-mono text-[19px] leading-tight font-bold tracking-wide">
            <span className="shrink-0">{v.displayNumber}</span>
            {v.customerName && <NameTag name={v.customerName} className="font-sans tracking-normal" />}
            {pending && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-sans text-[11px] font-semibold tracking-normal text-amber-600 dark:text-amber-400">
                Not synced
              </span>
            )}
          </p>
          <p className="mt-1 truncate text-[14px] text-muted">
            <span className="font-mono font-medium text-fg/80">{formatPhone(v.phone)}</span>
            {v.model ? ` · ${v.model}` : ""}
          </p>
        </div>
      </Link>
      {/* Opens the phone's dialer with the number, like tapping a contact. */}
      <a
        href={`tel:${v.phone}`}
        onClick={() => haptic()}
        draggable={false}
        aria-label={`Call ${v.customerName || v.displayNumber}`}
        className="pressable mx-2 flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
      >
        <Phone className="size-5" />
      </a>
    </div>
  );
}

export function VehicleCardSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="size-11 shrink-0 animate-pulse rounded-xl bg-surface-2" />
      <div className="flex-1 space-y-2">
        <div className="h-5 w-32 animate-pulse rounded-md bg-surface-2" />
        <div className="h-3.5 w-44 animate-pulse rounded-md bg-surface-2" />
      </div>
    </div>
  );
}

const REVEAL = 92;

/** Swipe a card left to show a Delete button. */
export function SwipeToDelete({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const settle = (to: boolean) => {
    setOpen(to);
    animate(x, to ? -REVEAL : 0, { type: "spring", stiffness: 500, damping: 40 });
  };
  return (
    <div className="relative overflow-hidden rounded-2xl">
      <button
        type="button"
        onClick={() => {
          haptic(15);
          settle(false);
          onDelete();
        }}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        className="absolute inset-y-0 right-0 flex w-[92px] flex-col items-center justify-center gap-1 rounded-2xl bg-danger text-[13px] font-semibold text-white"
      >
        <Trash2 className="size-5" /> Delete
      </button>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -REVEAL, right: 0 }}
        dragElastic={0.08}
        style={{ x }}
        onDragEnd={(_, info) => settle(info.offset.x < -40 || (open && info.offset.x < 30))}
        onClickCapture={(e) => {
          // While open (or just dragged), a tap closes instead of opening the vehicle.
          if (open || Math.abs(x.get()) > 4) {
            e.preventDefault();
            e.stopPropagation();
            settle(false);
          }
        }}
        className="relative touch-pan-y"
      >
        {children}
      </motion.div>
    </div>
  );
}
