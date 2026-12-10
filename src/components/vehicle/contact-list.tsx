"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Phone } from "lucide-react";
import { formatPhone } from "@/lib/vehicle";
import type { IndexEntry } from "@/lib/vehicle-index";
import { haptic } from "@/lib/utils";

const letterOf = (name: string) => {
  const c = name.trim().charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

/** All customers A–Z with letter headers and a jump bar, like the phone's contacts app. */
export function ContactList({ entries }: { entries: IndexEntry[] }) {
  const groups = useMemo(() => {
    const sorted = [...entries].sort(
      (a, b) => a.c.localeCompare(b.c, undefined, { sensitivity: "base" }) || a.d.localeCompare(b.d),
    );
    const map = new Map<string, IndexEntry[]>();
    for (const e of sorted) {
      const l = letterOf(e.c);
      const g = map.get(l);
      if (g) g.push(e);
      else map.set(l, [e]);
    }
    // "#" (names not starting with A–Z) goes last, like phone contacts.
    return [...map.entries()].sort(([a], [b]) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b)));
  }, [entries]);

  // Paint the first rows at once, the rest right after (keeps slower Android phones smooth).
  const [limit, setLimit] = useState(40);
  useEffect(() => {
    const t = setTimeout(() => setLimit(Infinity), 50);
    return () => clearTimeout(t);
  }, []);
  const shown = useMemo(() => {
    let left = limit;
    const out: [string, IndexEntry[]][] = [];
    for (const [l, list] of groups) {
      if (left <= 0) break;
      out.push([l, list.slice(0, left)]);
      left -= list.length;
    }
    return out;
  }, [groups, limit]);

  const jump = (letter: string) => {
    const el = document.getElementById(`letter-${letter}`);
    if (!el) return;
    haptic(8);
    // Below the sticky app header.
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 64, behavior: "auto" });
  };

  if (!entries.length) return null;

  return (
    <section aria-label="All customers" className="relative">
      <h2 className="mb-1 px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
        All customers · A–Z
      </h2>
      <div className="pr-6">
        {shown.map(([letter, list]) => (
          <div key={letter} id={`letter-${letter}`} className="[content-visibility:auto] [contain-intrinsic-size:auto_400px]">
            <p className="sticky top-14 z-10 -mx-1 bg-bg/90 px-2 py-1.5 text-[13px] font-bold text-accent-ink backdrop-blur">
              {letter}
            </p>
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {list.map((e) => (
                <li key={e.n} className="flex items-center">
                  <Link
                    href={`/v/${encodeURIComponent(e.n)}`}
                    prefetch={false}
                    onClick={() => haptic()}
                    className="pressable flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[14px] font-bold text-accent-ink">
                      {initials(e.c) || "?"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-semibold">{e.c}</span>
                      <span className="block truncate text-[13px] text-muted">
                        <span className="font-mono font-semibold text-fg/80">{e.d}</span>
                        {e.m ? ` · ${e.m}` : ""} · {formatPhone(e.p)}
                      </span>
                    </span>
                  </Link>
                  <a
                    href={`tel:${e.p}`}
                    onClick={() => haptic()}
                    aria-label={`Call ${e.c}`}
                    className="pressable mr-2 flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  >
                    <Phone className="size-5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* A–Z jump bar */}
      <nav
        aria-label="Jump to letter"
        className="fixed top-1/2 right-0.5 z-20 flex -translate-y-1/2 flex-col items-center rounded-full py-1 select-none"
        onTouchMove={(ev) => {
          const t = ev.touches[0];
          const el = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null;
          const l = el?.dataset.letter;
          if (l) jump(l);
        }}
      >
        {groups.map(([letter]) => (
          <button
            key={letter}
            data-letter={letter}
            onClick={() => jump(letter)}
            className="flex h-[18px] w-5 items-center justify-center text-[11px] font-bold text-accent-ink"
            style={{ touchAction: "none" }}
          >
            {letter}
          </button>
        ))}
      </nav>
    </section>
  );
}
