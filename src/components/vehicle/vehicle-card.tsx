"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatPhone, type VehicleDTO } from "@/lib/vehicle";
import { haptic } from "@/lib/utils";
import { TypeIcon } from "./type-icon";

export function VehicleCard({ v }: { v: VehicleDTO }) {
  return (
    <Link
      href={`/v/${encodeURIComponent(v.vehicleNumber)}`}
      onClick={() => haptic()}
      className="pressable flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-soft"
    >
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
        <TypeIcon type={v.vehicleType} className="size-[22px]" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-[19px] leading-tight font-bold tracking-wide">{v.displayNumber}</p>
        <p className="mt-0.5 truncate text-[13px] text-muted">
          {v.customerName} · {formatPhone(v.phone)}
        </p>
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted/50" />
    </Link>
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
