"use client";

import { stagePin } from "@/lib/offline-pin";
import { startTransition, useActionState, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Delete, Loader2, Lock } from "lucide-react";
import { cn, haptic } from "@/lib/utils";
import { login, type LoginState } from "./actions";

const MAX = 12;
const MIN = 4;
const KEYS = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
] as const;

export function LoginForm({ next, lockedNotice }: { next: string; lockedNotice?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const lockedUntil = state?.lockedUntil && state.lockedUntil > now ? state.lockedUntil : 0;
  const disabled = pending || !!lockedUntil;

  // Wrong PIN: shake, buzz, clear.
  useEffect(() => {
    if (state?.error) {
      setShake((k) => k + 1);
      haptic(40);
      setPin("");
    }
  }, [state]);

  // Countdown while locked out.
  useEffect(() => {
    if (!state?.lockedUntil) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state?.lockedUntil]);

  const submit = useCallback(
    (value: string) => {
      if (value.length < MIN || disabled) return;
      haptic(12);
      const fd = new FormData();
      fd.set("pin", value);
      fd.set("next", next);
      // Keep a hash of this PIN aside; it is kept for offline unlock only if the server accepts it.
      void stagePin(value).finally(() => startTransition(() => action(fd)));
    },
    [action, disabled, next],
  );

  const press = useCallback(
    (d: string) => {
      if (disabled) return;
      haptic(6);
      setPin((p) => (p.length >= MAX ? p : p + d));
    },
    [disabled],
  );

  const back = useCallback(() => {
    if (disabled) return;
    haptic(6);
    setPin((p) => p.slice(0, -1));
  }, [disabled]);

  // Physical keyboard support.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Enter") submit(pin);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, back, submit, pin]);

  const remaining = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const message = lockedUntil
    ? `Too many wrong tries. Wait ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
    : state?.error && !state.lockedUntil
      ? state.error
      : lockedNotice && !state
        ? lockedNotice
        : "";

  return (
    <div className="mt-auto flex flex-col items-center pt-8">
      <p className="flex items-center gap-1.5 text-[15px] font-medium text-muted">
        <Lock className="size-4" /> Enter PIN
      </p>

      {/* Dots */}
      <motion.div
        key={shake}
        animate={shake ? { x: [0, -12, 12, -8, 8, -4, 0] } : undefined}
        transition={{ duration: 0.4 }}
        className="mt-5 flex h-6 items-center justify-center gap-3.5"
        aria-live="polite"
        aria-label={`${pin.length} digits entered`}
      >
        {pin.length === 0 ? (
          Array.from({ length: 4 }).map((_, i) => (
            <span
              key={i}
              className={cn("size-3.5 rounded-full border-2", state?.error ? "border-danger/60" : "border-muted/40")}
            />
          ))
        ) : (
          <AnimatePresence initial={false}>
            {pin.split("").map((_, i) => (
              <motion.span
                key={i}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 700, damping: 30 }}
                className="size-3.5 rounded-full bg-accent shadow-[0_0_12px_var(--accent-glow)]"
              />
            ))}
          </AnimatePresence>
        )}
      </motion.div>

      <p
        role="alert"
        className={cn(
          "mt-4 min-h-5 text-center text-sm",
          state?.error || lockedUntil ? "text-danger" : "text-muted",
        )}
      >
        {message}
      </p>

      {/* Dial pad */}
      <div className="mt-6 grid w-full max-w-[320px] grid-cols-3 gap-x-6 gap-y-4">
        {KEYS.map(([d, letters]) => (
          <Key key={d} onPress={() => press(d)} disabled={disabled} label={d}>
            <span className="text-[30px] leading-none font-light">{d}</span>
            <span className="mt-0.5 h-3 text-[9px] font-semibold tracking-[0.2em] text-muted">{letters}</span>
          </Key>
        ))}
        <Key onPress={back} disabled={disabled || !pin} label="Delete" variant="ghost">
          <Delete className="size-7" strokeWidth={1.6} />
        </Key>
        <Key onPress={() => press("0")} disabled={disabled} label="0">
          <span className="text-[30px] leading-none font-light">0</span>
          <span className="mt-0.5 h-3 text-[11px] text-muted">+</span>
        </Key>
        <Key
          onPress={() => submit(pin)}
          disabled={disabled || pin.length < MIN}
          label="Unlock"
          variant="accent"
        >
          {pending ? <Loader2 className="size-7 animate-spin" /> : <ArrowRight className="size-7" strokeWidth={2.2} />}
        </Key>
      </div>
    </div>
  );
}

function Key({
  children,
  onPress,
  disabled,
  label,
  variant = "digit",
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  label: string;
  variant?: "digit" | "ghost" | "accent";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      // Fire on press (not release) so fast typing never feels laggy.
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        onPress();
      }}
      // Keyboard activation (Enter/Space on a focused key) has detail === 0.
      onClick={(e) => {
        if (e.detail === 0) onPress();
      }}
      className={cn(
        "mx-auto flex aspect-square w-full max-w-[84px] flex-col items-center justify-center rounded-full transition-[transform,background-color,opacity] duration-150 select-none active:scale-90 disabled:opacity-35",
        variant === "digit" &&
          "border border-border bg-surface/70 text-fg shadow-soft backdrop-blur-sm active:bg-accent-soft",
        variant === "ghost" && "text-muted active:bg-surface-2",
        variant === "accent" && "bg-accent text-accent-fg shadow-[0_10px_28px_-8px_var(--accent-glow)] active:brightness-110",
      )}
    >
      {children}
    </button>
  );
}
