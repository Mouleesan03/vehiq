"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Phone } from "lucide-react";
import { formatPhone } from "@/lib/vehicle";
import type { IndexEntry } from "@/lib/vehicle-index";
import { cn, haptic } from "@/lib/utils";

const letterOf = (name: string) => {
  const c = name.trim().charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
};

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

/** Avatar letters: the customer's initials, or the bike number's letters when there is no name. */
export const avatarText = (name: string, display: string) =>
  initials(name) || display.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "#";

/** Height of the sticky app header, so a jumped-to letter lands just below it. */
const HEADER_OFFSET = 60;

/** All bikes A–Z by bike number with letter headers and a side index, like the phone's contacts app. */
export function ContactList({ entries }: { entries: IndexEntry[] }) {
  const groups = useMemo(() => {
    const sorted = [...entries].sort(
      (a, b) => a.d.localeCompare(b.d, undefined, { sensitivity: "base", numeric: true }),
    );
    const map = new Map<string, IndexEntry[]>();
    for (const e of sorted) {
      const l = letterOf(e.d);
      const g = map.get(l);
      if (g) g.push(e);
      else map.set(l, [e]);
    }
    // "#" (numbers not starting with A–Z) goes last, like phone contacts.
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

  // The side index shows only while the list is on screen.
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: "-40% 0px -20% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!entries.length) return null;

  return (
    <section ref={sectionRef} aria-label="All bikes">
      <h2 className="px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
        All bikes · {entries.length}
      </h2>
      <div className="mt-1 pr-5">
        {shown.map(([letter, list]) => (
          <div key={letter} id={`letter-${letter}`}>
            <p className="sticky top-14 z-10 -mx-4 bg-bg/95 px-5 py-1 text-[15px] font-bold text-accent-ink backdrop-blur">
              {letter}
            </p>
            <ul>
              {list.map((e) => (
                <li key={e.n} className="flex items-center [contain-intrinsic-size:auto_66px] [content-visibility:auto]">
                  <Link
                    href={`/v/${encodeURIComponent(e.n)}`}
                    prefetch={false}
                    onClick={() => haptic()}
                    className="pressable flex min-w-0 flex-1 items-center gap-3 py-1"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[15px] font-bold text-accent-ink">
                      {avatarText(e.c, e.d)}
                    </span>
                    <span className="min-w-0 flex-1 border-b border-border py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 font-mono text-[17px] font-bold tracking-wide">{e.d}</span>
                        {e.c && <NameTag name={e.c} />}
                      </span>
                      <span className="block truncate text-[14px] text-muted">
                        <span className="font-mono font-medium text-fg/80">{formatPhone(e.p)}</span>
                        {e.m ? ` · ${e.m}` : ""}
                      </span>
                    </span>
                  </Link>
                  <a
                    href={`tel:${e.p}`}
                    onClick={() => haptic()}
                    aria-label={`Call ${e.c || e.d}`}
                    className="pressable ml-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  >
                    <Phone className="size-5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <LetterIndex letters={groups.map(([l]) => l)} visible={inView} />
    </section>
  );
}

/** The customer's name as a small label beside the bike number. */
export function NameTag({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "min-w-0 truncate rounded-full bg-surface-2 px-2 py-0.5 text-[12px] leading-tight font-medium text-muted",
        className,
      )}
    >
      {name}
    </span>
  );
}

/**
 * Right-edge A–Z index. Tap a letter to glide there; drag along it to flip through
 * letters (a big bubble shows where you are), like the iPhone contacts app.
 */
function LetterIndex({ letters, visible }: { letters: string[]; visible: boolean }) {
  const [active, setActive] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout>>(undefined);

  const go = (letter: string, smooth: boolean) => {
    last.current = letter;
    clearTimeout(hide.current);
    setActive(letter);
    haptic(6);
    const el = document.getElementById(`letter-${letter}`);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
    window.scrollTo({ top, behavior: smooth ? "smooth" : "instant" });
  };

  const letterAt = (x: number, y: number) =>
    (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-letter]")?.dataset.letter;

  const end = () => {
    last.current = null;
    hide.current = setTimeout(() => setActive(null), 400);
  };

  return (
    <>
      <nav
        aria-label="Jump to letter"
        className={cn(
          "fixed top-1/2 right-0 z-30 flex -translate-y-1/2 touch-none flex-col items-center px-1 py-2 select-none transition-opacity duration-200",
          visible ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId);
          const l = letterAt(ev.clientX, ev.clientY);
          if (l) go(l, true);
        }}
        onPointerMove={(ev) => {
          if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return;
          // Find the letter at the finger's height, even if the finger drifts sideways.
          const rect = ev.currentTarget.getBoundingClientRect();
          const l = letterAt(rect.left + rect.width / 2, ev.clientY);
          if (l && l !== last.current) go(l, false);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {letters.map((l) => (
          <span
            key={l}
            data-letter={l}
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold transition-colors",
              active === l ? "bg-accent text-accent-fg" : "text-accent-ink",
            )}
          >
            {l}
          </span>
        ))}
      </nav>
      <AnimatePresence>
        {active && (
          <motion.div
            key="bubble"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none fixed inset-0 z-50 m-auto flex size-20 items-center justify-center rounded-3xl bg-surface-2/95 text-4xl font-bold text-accent-ink shadow-soft backdrop-blur"
          >
            {active}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
