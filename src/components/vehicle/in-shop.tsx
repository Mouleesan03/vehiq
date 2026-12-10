"use client";

import Link from "next/link";
import { CheckCircle2, Wrench } from "lucide-react";
import { useOpenJobs } from "@/lib/job-store";
import { timeAgo } from "@/lib/job";
import { cn, haptic } from "@/lib/utils";

/** Home screen: bikes in the shop now. Ready ones first, so they get handed over. */
export function InShop() {
  const jobs = useOpenJobs();
  if (!jobs?.length) return null;
  const sorted = [...jobs].sort(
    (a, b) => (a.status === "READY" ? 0 : 1) - (b.status === "READY" ? 0 : 1) || a.createdAt - b.createdAt,
  );
  const ready = jobs.filter((j) => j.status === "READY").length;

  return (
    <section className="mt-4">
      <h2 className="flex items-center gap-1.5 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
        <Wrench className="size-4" /> In shop · {jobs.length}
        {ready > 0 && (
          <span className="ml-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-600 normal-case dark:text-emerald-400">
            {ready} ready
          </span>
        )}
      </h2>
      <ul className="no-scrollbar -mx-4 mt-2 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1">
        {sorted.map((j) => {
          const isReady = j.status === "READY";
          return (
            <li key={j.id} className="w-[min(78vw,280px)] shrink-0 snap-start">
              <Link
                href={`/v/${encodeURIComponent(j.vehicleNumber)}`}
                prefetch={false}
                onClick={() => haptic()}
                className={cn(
                  "pressable block h-full rounded-2xl border p-3.5",
                  isReady ? "border-emerald-500/40 bg-emerald-500/8" : "border-amber-500/40 bg-amber-500/8",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[18px] font-bold tracking-wide">{j.displayNumber}</span>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                      isReady
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                    )}
                  >
                    {isReady ? <CheckCircle2 className="size-3" /> : <Wrench className="size-3" />}
                    {isReady ? "Ready" : "Working"}
                  </span>
                </span>
                <span className="mt-1 line-clamp-2 block text-[14px] leading-snug">{j.work}</span>
                <span className="mt-1.5 block truncate text-[12px] text-muted">
                  {[j.customerName, isReady && j.readyAt ? `ready ${timeAgo(j.readyAt)}` : `in ${timeAgo(j.createdAt)}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
