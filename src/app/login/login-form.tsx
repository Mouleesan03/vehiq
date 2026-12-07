"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { haptic } from "@/lib/utils";
import { login, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);
  const [numeric, setNumeric] = useState(true);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.error) {
      setShakeKey((k) => k + 1);
      haptic(30);
      if (inputRef.current) {
        inputRef.current.value = "";
        inputRef.current.focus();
      }
    }
  }, [state]);

  return (
    <form action={action} className="mt-12 space-y-4">
      <input type="hidden" name="next" value={next} />
      <motion.div
        key={shakeKey}
        animate={shakeKey ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
        transition={{ duration: 0.35 }}
        className="relative"
      >
        <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <Input
          ref={inputRef}
          name="pin"
          type="password"
          inputMode={numeric ? "numeric" : "text"}
          autoComplete="current-password"
          placeholder="PIN"
          autoFocus
          required
          aria-invalid={!!state?.error}
          className="h-16 pr-20 pl-12 text-center text-2xl tracking-[0.4em] placeholder:tracking-normal placeholder:text-[17px]"
        />
        <button
          type="button"
          onClick={() => {
            setNumeric((n) => !n);
            inputRef.current?.blur();
            setTimeout(() => inputRef.current?.focus(), 50);
          }}
          className="pressable absolute top-1/2 right-2 flex h-11 -translate-y-1/2 items-center rounded-xl px-3 text-xs font-semibold text-muted"
          aria-label="Switch keyboard"
        >
          {numeric ? "ABC" : "123"}
        </button>
      </motion.div>
      <p role="alert" className="min-h-5 text-center text-sm text-danger">
        {state?.error}
      </p>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : "Unlock"}
      </Button>
    </form>
  );
}
