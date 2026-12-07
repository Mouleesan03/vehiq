"use client";

import { RotateCcw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VehicleCard } from "@/components/vehicle/vehicle-card";
import { useEffect, useState } from "react";
import { useRecent } from "@/lib/recent";
import { isLockedNow } from "@/lib/auto-lock-script";
import { formatPhone } from "@/lib/vehicle";

export function OfflineView({ shopName, idleMs }: { shopName: string; idleMs: number }) {
  const all = useRecent();
  // Customer details stay hidden once the app has auto-locked.
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => setUnlocked(!isLockedNow(idleMs)), [idleMs]);
  const recent = unlocked ? all : [];
  return (
    <main className="mx-auto min-h-dvh max-w-[480px] px-4 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-center text-center">
        <div className="flex size-16 items-center justify-center rounded-3xl bg-amber-500/12 text-amber-500">
          <WifiOff className="size-7" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">You&apos;re offline</h1>
        <p className="mt-1 text-[15px] text-muted">{shopName} needs internet for this page.</p>
        <Button size="lg" className="mt-6 w-full" onClick={() => location.reload()}>
          <RotateCcw /> Try again
        </Button>
      </div>
      {recent.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-2.5 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
            Saved on this phone
          </h2>
          <ul className="space-y-2.5">
            {recent.map((v) => (
              <li key={v.vehicleNumber} className="space-y-1.5">
                <VehicleCard v={v} />
                <a
                  href={`tel:${v.phone}`}
                  className="pressable flex h-11 items-center justify-center rounded-xl bg-accent-soft text-sm font-semibold text-accent-ink"
                >
                  Call {formatPhone(v.phone)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
