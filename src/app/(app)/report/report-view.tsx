"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Bike, CalendarDays, ChevronDown, Download } from "lucide-react";
import { VehicleCard } from "@/components/vehicle/vehicle-card";
import { BackupCard } from "@/components/shell/backup-card";
import { refreshIndex, toDTO, useVehicleIndex, type IndexEntry } from "@/lib/vehicle-index";
import { cn, haptic } from "@/lib/utils";

type Range = "7" | "30" | "all";

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const DAY = 24 * 3600 * 1000;

/** Same model however it was typed ("honda dio" = "Honda Dio"). */
const modelKey = (m?: string) => (m ?? "").trim().replace(/\s+/g, " ").toLowerCase();

function dayLabel(key: string, today: string, yesterday: string) {
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: y === new Date().getFullYear() ? undefined : "numeric",
  });
}

/** Total vehicles and how many were added each day (from the list kept on the phone). */
export function ReportView() {
  const index = useVehicleIndex();
  const [range, setRange] = useState<Range>("30");
  const [open, setOpen] = useState<string | null>(null);
  // Bike model filter: null = all models, "" = bikes with no model saved.
  const [model, setModel] = useState<string | null>(null);

  useEffect(() => {
    void refreshIndex(true); // make sure "added" dates are current
  }, []);

  const [now] = useState(() => Date.now());
  const today = dayKey(now);
  const yesterday = dayKey(now - DAY);

  // Every model in the shop with how many bikes, most common first.
  const models = useMemo(() => {
    const counts = new Map<string, { label: string; n: number }>();
    for (const e of index ?? []) {
      const key = modelKey(e.m);
      const c = counts.get(key);
      if (c) c.n++;
      else counts.set(key, { label: e.m?.trim() || "No model", n: 1 });
    }
    return [...counts.entries()]
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => (a.key === "" ? 1 : b.key === "" ? -1 : b.n - a.n || a.label.localeCompare(b.label)));
  }, [index]);

  const filtered = useMemo(
    () => (model === null ? (index ?? []) : (index ?? []).filter((e) => modelKey(e.m) === model)),
    [index, model],
  );

  const stats = useMemo(() => {
    const list = filtered;
    const t0 = startOfDay(now);
    const weekStart = t0 - 6 * DAY;
    const month = new Date(now);
    const monthStart = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
    const byDay = new Map<string, IndexEntry[]>();
    let undated = 0;
    for (const e of list) {
      if (!e.a) {
        undated++;
        continue;
      }
      const k = dayKey(e.a);
      const arr = byDay.get(k);
      if (arr) arr.push(e);
      else byDay.set(k, [e]);
    }
    const count = (from: number) => list.filter((e) => e.a && e.a >= from).length;
    return {
      total: list.length,
      today: count(t0),
      week: count(weekStart),
      month: count(monthStart),
      byDay,
      undated,
    };
  }, [filtered, now]);

  // Bars for the last 14 days.
  const bars = useMemo(() => {
    const out: { key: string; n: number; label: string }[] = [];
    for (let i = 13; i >= 0; i--) {
      const ms = now - i * DAY;
      const key = dayKey(ms);
      out.push({ key, n: stats.byDay.get(key)?.length ?? 0, label: String(new Date(ms).getDate()) });
    }
    return out;
  }, [stats, now]);
  const maxBar = Math.max(1, ...bars.map((b) => b.n));

  const days = useMemo(() => {
    const from = range === "all" ? 0 : startOfDay(now) - (Number(range) - 1) * DAY;
    return [...stats.byDay.entries()]
      .filter(([, list]) => (list[0].a ?? 0) >= from)
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([key, list]) => ({ key, list: [...list].sort((x, y) => (y.a ?? 0) - (x.a ?? 0)) }));
  }, [stats, range, now]);
  const inRange = days.reduce((n, d) => n + d.list.length, 0);

  if (!index) {
    return (
      <div className="px-4 pt-2">
        <div className="h-32 animate-pulse rounded-3xl bg-surface-2" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-1">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 px-1 text-2xl font-semibold tracking-tight">
          <BarChart3 className="size-6 text-accent-ink" /> Report
        </h1>
        <button
          onClick={() => exportCsv(filtered, model === null ? undefined : models.find((m) => m.key === model)?.label)}
          className="pressable flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-[14px] font-medium"
        >
          <Download className="size-4" /> Export
        </button>
      </div>

      {models.length > 0 && (
        <div className="mt-4">
          <p className="flex items-center gap-1.5 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
            <Bike className="size-4" /> Bike model
          </p>
          <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
            {[{ key: null as string | null, label: "All", n: index.length }, ...models].map((m) => {
              const on = model === m.key;
              return (
                <button
                  key={m.key ?? "all"}
                  onClick={() => {
                    haptic();
                    setModel(m.key);
                    setOpen(null);
                  }}
                  aria-pressed={on}
                  className={cn(
                    "pressable flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium whitespace-nowrap",
                    on ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-fg",
                  )}
                >
                  {m.label}
                  <span className={cn("text-[12px] font-bold tabular-nums", on ? "opacity-80" : "text-muted")}>{m.n}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <section className="mt-4 rounded-3xl border border-border bg-surface p-5 shadow-soft">
        <p className="text-[13px] font-semibold tracking-wide text-muted uppercase">
          {model === null ? "Total vehicles" : models.find((m) => m.key === model)?.label ?? "Total vehicles"}
        </p>
        <p className="mt-1 text-5xl font-bold tracking-tight tabular-nums">{stats.total}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Stat label="Today" value={stats.today} />
          <Stat label="Last 7 days" value={stats.week} />
          <Stat label="This month" value={stats.month} />
        </div>
      </section>

      <section className="mt-4 rounded-3xl border border-border bg-surface p-4 shadow-soft">
        <p className="px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">Added — last 14 days</p>
        <div className="mt-3 flex h-28 items-end gap-1" role="img" aria-label="Vehicles added per day, last 14 days">
          {bars.map((b) => (
            <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              {b.n > 0 && <span className="text-[10px] font-semibold tabular-nums text-muted">{b.n}</span>}
              <div
                className={cn("w-full rounded-md", b.n ? "bg-accent" : "bg-surface-2")}
                style={{ height: b.n ? `${Math.max(8, (b.n / maxBar) * 100)}%` : "4px" }}
              />
              <span className={cn("text-[10px] tabular-nums", b.key === today ? "font-bold text-fg" : "text-muted")}>
                {b.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-6 flex items-center justify-between px-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">
          <CalendarDays className="size-4" /> Date wise · {inRange}
        </h2>
        <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
          {(
            [
              ["7", "7 days"],
              ["30", "30 days"],
              ["all", "All"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => {
                haptic();
                setRange(v);
              }}
              aria-pressed={range === v}
              className={cn(
                "pressable h-8 rounded-lg px-2.5 text-[13px] font-medium",
                range === v ? "bg-surface text-fg shadow-soft" : "text-muted",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {days.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No vehicles added in this period.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {days.map(({ key, list }) => {
            const isOpen = open === key;
            return (
              <li key={key} className="overflow-hidden rounded-2xl border border-border bg-surface">
                <button
                  onClick={() => {
                    haptic();
                    setOpen(isOpen ? null : key);
                  }}
                  aria-expanded={isOpen}
                  className="pressable flex w-full items-center gap-3 p-4 text-left"
                >
                  <span className="flex-1 text-[16px] font-semibold">{dayLabel(key, today, yesterday)}</span>
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[13px] font-bold text-accent-ink tabular-nums">
                    {list.length}
                  </span>
                  <ChevronDown className={cn("size-5 text-muted transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <ul className="space-y-2 px-2 pb-2">
                    {list.map((e) => (
                      <li key={e.n}>
                        <VehicleCard v={toDTO(e)} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <BackupCard />
      {stats.undated > 0 && (
        <p className="mt-4 text-center text-xs text-muted">{stats.undated} without a date yet — they appear after the next sync.</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3 py-2.5">
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      <p className="text-[12px] text-muted">{label}</p>
    </div>
  );
}

/** Download every customer as a CSV file (opens in Excel / Google Sheets). */
function exportCsv(list: IndexEntry[], modelLabel?: string) {
  haptic();
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = [...list]
    .sort((a, b) => a.d.localeCompare(b.d, undefined, { numeric: true }))
    .map((e) =>
      [e.d, e.c, e.p, e.m ?? "", e.o ?? "", e.a ? new Date(e.a).toLocaleDateString("en-CA") : ""].map(cell).join(","),
    );
  const csv = ["Bike number,Customer,Phone,Model,Notes,Added", ...rows].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  const tag = modelLabel ? `-${modelLabel.replace(/[^\w]+/g, "-").toLowerCase()}` : "";
  a.download = `bikes${tag}-${new Date().toLocaleDateString("en-CA")}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
