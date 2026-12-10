"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, ChevronRight, History, Plus, ScanLine, Search, SearchX, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  SwipeToDelete,
  VehicleCard,
  VehicleCardSkeleton,
} from "@/components/vehicle/vehicle-card";
import { clearRecent, useRecent } from "@/lib/recent";
import { searchIndex, useVehicleIndex } from "@/lib/vehicle-index";
import { useOutbox } from "@/lib/outbox";
import { DeleteSheet } from "@/components/vehicle/delete-vehicle";
import { ContactList } from "@/components/vehicle/contact-list";
import { InShop } from "@/components/vehicle/in-shop";
import { cn, haptic } from "@/lib/utils";
import { useKeyboard } from "@/hooks/use-keyboard";
import { avatarText } from "@/components/vehicle/contact-list";
import {
  normalizeVehicleNumber,
  VEHICLE_NUMBER_RE,
  type VehicleDTO,
} from "@/lib/vehicle";

const SS_KEY = "vehiq:last-query";

type Status = "idle" | "loading" | "done" | "error";

export function SearchView() {
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<VehicleDTO[]>([]);
  const [remoteStatus, setStatus] = useState<Status>("idle");
  const recent = useRecent();
  const index = useVehicleIndex();
  const local = useMemo(
    () => (index ? searchIndex(index, q) : null),
    [index, q],
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const kb = useKeyboard();

  // Restore the last query when coming back from a vehicle page.
  useEffect(() => {
    try {
      const last = sessionStorage.getItem(SS_KEY);
      if (last) setQ(last);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(SS_KEY, q);
    } catch {}
    const term = q.trim();
    if (!term || index) {
      setStatus("idle");
      setRemote([]);
      return;
    }
    setStatus((s) => (s === "done" ? s : "loading"));
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: ctrl.signal,
        });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { results: VehicleDTO[] };
        setRemote(data.results);
        setStatus("done");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setStatus("error");
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, index]);

  const results = local ?? remote;
  const status: Status = local ? "done" : remoteStatus;

  const term = q.trim();
  const normalized = normalizeVehicleNumber(term);
  const canRegister =
    VEHICLE_NUMBER_RE.test(normalized) &&
    /\p{L}/u.test(normalized) &&
    /\d/.test(normalized);

  return (
    <div className="px-4 pt-2 pb-20">
      {/* Search sits at the bottom, above the tabs, within thumb reach on big Android phones. */}
      <div
        className={cn(
          "fixed inset-x-0 z-30 mx-auto max-w-[480px] px-3 transition-[bottom] duration-200",
          kb.open ? "bottom-2" : "bottom-[calc(4.75rem+max(0.5rem,env(safe-area-inset-bottom)))]",
        )}
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-5 -translate-y-1/2 text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            enterKeyHint="search"
            autoCapitalize="characters"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search number, name or phone"
            aria-label="Search vehicles"
            className="h-14 w-full rounded-[22px] border border-border bg-surface pr-14 pl-12 text-[17px] font-medium shadow-soft outline-none transition-[border-color,box-shadow] duration-200 placeholder:font-normal placeholder:text-muted/80 focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              aria-label="Clear"
              className="pressable absolute top-1/2 right-1.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-2xl text-muted"
            >
              <X className="size-5" />
            </button>
          )}
        </div>
      </div>

      <div>
        {!term ? (
          <>
            {index && <TotalStrip total={index.length} today={index.filter((e) => (e.a ?? 0) >= startOfToday()).length} />}
            <InShop />
            {index?.length ? (
              <>
                {recent.length > 0 && <RecentStrip recent={recent} />}
                <div className="mt-5">
                  <ContactList entries={index} />
                </div>
              </>
            ) : (
              <RecentList recent={recent} />
            )}
          </>
        ) : status === "loading" ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((i) => (
              <VehicleCardSkeleton key={i} />
            ))}
          </div>
        ) : status === "error" ? (
          <Empty
            icon={<SearchX />}
            title="Couldn't search"
            text="Check your connection and try again."
          />
        ) : results.length === 0 ? (
          <div>
            <Empty
              icon={<SearchX />}
              title="No match"
              text={`Nothing found for “${term}”.`}
            />
            {canRegister && (
              <Link
                href={`/add?number=${encodeURIComponent(term)}`}
                className={cn(buttonVariants({ size: "lg" }), "mt-2 w-full")}
              >
                <Plus /> Register {term.toUpperCase()}
              </Link>
            )}
          </div>
        ) : (
          <ResultList items={results} />
        )}
      </div>
    </div>
  );
}

function ResultList({ items }: { items: VehicleDTO[] }) {
  const [target, setTarget] = useState<VehicleDTO | null>(null);
  const outbox = useOutbox();
  const pending = useMemo(() => new Set(outbox.map((o) => o.number)), [outbox]);
  return (
    <>
      <DeleteSheet target={target} onClose={() => setTarget(null)} />
      <ul className="space-y-2.5">
        <AnimatePresence initial={false}>
          {items.map((v) => (
            <motion.li
              key={v.vehicleNumber}
              layout="position"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.12 } }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <SwipeToDelete onDelete={() => setTarget(v)}>
                <VehicleCard v={v} pending={pending.has(v.vehicleNumber)} />
              </SwipeToDelete>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    {items.length > 0 && <p className="mt-3 text-center text-xs text-muted/80">Swipe a card left to delete</p>}
    </>
  );
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function TotalStrip({ total, today }: { total: number; today: number }) {
  return (
    <Link
      href="/report"
      className="pressable mb-5 flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-soft"
    >
      <div className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
        <BarChart3 className="size-5" />
      </div>
      <div className="flex-1">
        <p className="text-[13px] text-muted">Total vehicles</p>
        <p className="text-xl leading-tight font-bold tabular-nums">{total}</p>
      </div>
      {today > 0 && (
        <span className="rounded-full bg-emerald-500/12 px-2.5 py-1 text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">
          +{today} today
        </span>
      )}
      <ChevronRight className="size-5 text-muted/50" />
    </Link>
  );
}

function RecentList({ recent }: { recent: VehicleDTO[] }) {
  if (!recent.length) {
    return (
      <div className="mt-10 flex flex-col items-center text-center">
        <div className="flex size-16 items-center justify-center rounded-3xl bg-accent-soft text-accent-ink">
          <Search className="size-7" />
        </div>
        <p className="mt-4 text-[17px] font-semibold">Find a vehicle</p>
        <p className="mt-1 max-w-[260px] text-sm text-muted">
          Type part of a number plate or the customer&apos;s phone number.
        </p>
        <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
          <Link
            href="/scan"
            className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}
          >
            <ScanLine /> Scan
          </Link>
          <Link
            href="/add"
            className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}
          >
            <Plus /> Add
          </Link>
        </div>
      </div>
    );
  }
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">
          <History className="size-4" /> Recently viewed
        </h2>
        <button
          onClick={clearRecent}
          className="pressable -mr-2 h-10 rounded-xl px-2 text-[13px] font-medium text-muted"
        >
          Clear
        </button>
      </div>
      <ResultList items={recent} />
    </section>
  );
}

function Empty({
  icon,
  title,
  text,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <div className="flex size-14 items-center justify-center rounded-3xl bg-surface-2 text-muted [&_svg]:size-6">
        {icon}
      </div>
      <p className="mt-4 text-[17px] font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{text}</p>
    </div>
  );
}

/** Recently opened customers as a row of avatars, like favourites in the phone's contacts. */
function RecentStrip({ recent }: { recent: VehicleDTO[] }) {
  return (
    <section>
      <div className="flex items-center justify-between px-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">
          <History className="size-4" /> Recent
        </h2>
        <button onClick={clearRecent} className="pressable -mr-2 h-9 rounded-xl px-2 text-[13px] font-medium text-muted">
          Clear
        </button>
      </div>
      <ul className="no-scrollbar -mx-4 mt-1 flex gap-1 overflow-x-auto px-3">
        {recent.map((v) => (
          <li key={v.vehicleNumber} className="shrink-0">
            <Link
              href={`/v/${encodeURIComponent(v.vehicleNumber)}`}
              prefetch={false}
              onClick={() => haptic()}
              className="pressable flex w-[76px] flex-col items-center rounded-2xl px-1 py-2 text-center"
            >
              <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-[18px] font-bold text-accent-ink">
                {avatarText(v.customerName, v.displayNumber)}
              </span>
              <span className="mt-1.5 w-full truncate font-mono text-[12px] font-bold">{v.displayNumber}</span>
              {v.customerName && (
                <span className="w-full truncate text-[11px] text-muted">{v.customerName.split(" ")[0]}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
