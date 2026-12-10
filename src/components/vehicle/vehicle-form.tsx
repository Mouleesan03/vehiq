"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useKeyboard } from "@/hooks/use-keyboard";
import { saveVehicle } from "@/lib/outbox";
import { modelSuggestions, useVehicleIndex } from "@/lib/vehicle-index";
import { addRecent, updateRecent } from "@/lib/recent";
import { cn, haptic } from "@/lib/utils";
import { VEHICLE_TYPE_LABEL, type VehicleTypeValue, withoutProvince } from "@/lib/vehicle";
import type { FieldErrors } from "@/lib/validation";
import { TypeIcon } from "./type-icon";

type Props = {
  mode: "create" | "edit";
  originalNumber?: string;
  initial: {
    vehicleNumber: string;
    customerName: string;
    phone: string;
    vehicleType: VehicleTypeValue;
    model?: string;
    notes?: string;
  };
  types: VehicleTypeValue[];
  typeLabel: string; // e.g. "Bike" or "Vehicle"
};

export function VehicleForm({ mode, originalNumber, initial, types, typeLabel }: Props) {
  const router = useRouter();
  const kb = useKeyboard();
  const [values, setValues] = useState({ model: "", notes: "", ...initial });
  const index = useVehicleIndex();
  const models = useMemo(() => modelSuggestions(index), [index]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [existing, setExisting] = useState<string>();
  const [pending, start] = useTransition();

  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
    if (k === "vehicleNumber") setExisting(undefined);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    haptic();
    setFormError(undefined);
    start(async () => {
      const res = await saveVehicle(mode, values, originalNumber);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.formError);
        setExisting(res.existing);
        haptic(30);
        if (res.formError) toast.error(res.formError);
        return;
      }
      if (mode === "edit" && originalNumber) updateRecent(originalNumber, res.vehicle);
      else addRecent(res.vehicle);
      const url = `/v/${encodeURIComponent(res.vehicle.vehicleNumber)}`;
      if (res.local) {
        toast.success("Saved on this phone", { description: "It will sync when the internet is back." });
        // Full navigation so the offline screen can show it.
        window.location.replace(url);
        return;
      }
      toast.success(mode === "create" ? `${res.vehicle.displayNumber} registered` : "Changes saved");
      router.replace(url);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5 px-4 pt-2 pb-28">
      <Field label={`${typeLabel} number`} error={errors.vehicleNumber}>
        <Input
          value={values.vehicleNumber}
          onChange={(e) => set("vehicleNumber", e.target.value.toUpperCase())}
          // "WP BAB-1234" -> "BAB-1234": the shop does not keep the province code.
          onBlur={(e) => set("vehicleNumber", withoutProvince(e.target.value.toUpperCase().trim()))}
          placeholder="BAB-1234"
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
          autoFocus={mode === "create" && !initial.vehicleNumber}
          aria-invalid={!!errors.vehicleNumber}
          className="font-mono text-xl font-bold tracking-wider uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
        />
      </Field>
      {existing && (
        <Link
          href={`/v/${encodeURIComponent(existing)}`}
          className="pressable -mt-3 inline-flex h-11 items-center rounded-xl px-1 text-[15px] font-semibold text-accent-ink"
        >
          Open existing record →
        </Link>
      )}

      <Field label={`${typeLabel} model`} error={errors.model} hint="Pick one or type a new model">
        <Input
          value={values.model}
          onChange={(e) => set("model", e.target.value)}
          placeholder="e.g. Honda Dio"
          autoCapitalize="words"
          autoComplete="off"
          enterKeyHint="next"
          aria-invalid={!!errors.model}
        />
      </Field>
      <ModelChips value={values.model} models={models} onPick={(m) => set("model", m)} />

      <Field label="Customer name (optional)" error={errors.customerName}>
        <Input
          value={values.customerName}
          onChange={(e) => set("customerName", e.target.value)}
          placeholder="Full name"
          autoCapitalize="words"
          autoComplete="off"
          enterKeyHint="next"
          autoFocus={mode === "create" && !!initial.vehicleNumber}
          aria-invalid={!!errors.customerName}
        />
      </Field>

      <Field label="Phone" error={errors.phone} hint="Mobile, e.g. 077 123 4567">
        <Input
          value={values.phone}
          onChange={(e) => set("phone", e.target.value)}
          placeholder="07X XXX XXXX"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={!!errors.phone}
        />
      </Field>

      {types.length > 1 && (
        <Field label="Type">
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {types.map((t) => {
              const active = values.vehicleType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    haptic();
                    set("vehicleType", t);
                  }}
                  aria-pressed={active}
                  className={cn(
                    "pressable flex h-12 shrink-0 items-center gap-2 rounded-2xl border px-4 text-[15px] font-medium",
                    active ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface text-fg",
                  )}
                >
                  <TypeIcon type={t} className="size-5" />
                  {VEHICLE_TYPE_LABEL[t]}
                </button>
              );
            })}
          </div>
        </Field>
      )}

      <Field label="Notes (optional)" error={errors.notes}>
        <textarea
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="e.g. Service every 3 months, prefers WhatsApp"
          rows={3}
          maxLength={500}
          className="w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3 text-[16px] outline-none placeholder:text-muted/70 focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)]"
        />
      </Field>

      {formError && <p className="text-center text-sm text-danger">{formError}</p>}

      <div
        className="fixed inset-x-0 z-40 mx-auto max-w-[480px] px-4 transition-[bottom] duration-150"
        style={{
          bottom: kb.open
            ? `calc(${kb.inset}px + 0.75rem)`
            : "calc(5.25rem + max(0.5rem, env(safe-area-inset-bottom)))",
        }}
      >
        <Button type="submit" size="lg" className="w-full text-[17px]" disabled={pending}>
          <AnimatePresence mode="wait" initial={false}>
            {pending ? (
              <motion.span key="l" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Loader2 className="animate-spin" />
              </motion.span>
            ) : (
              <motion.span
                key="s"
                className="flex items-center gap-2"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Check /> {mode === "create" ? `Save ${typeLabel.toLowerCase()}` : "Save changes"}
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>
    </form>
  );
}

/** Quick picks for the model field; typing a new name creates it (it shows here next time). */
function ModelChips({ value, models, onPick }: { value: string; models: string[]; onPick: (m: string) => void }) {
  const q = value.trim().toLowerCase();
  const exact = models.some((m) => m.toLowerCase() === q);
  const list = (q ? models.filter((m) => m.toLowerCase().includes(q)) : models).slice(0, 10);
  if (exact && list.length <= 1) return null;
  return (
    <div className="no-scrollbar -mx-4 -mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
      {q && !exact && (
        <span className="flex h-10 shrink-0 items-center rounded-full border border-dashed border-accent px-3.5 text-[14px] font-medium text-accent-ink">
          + New: {value.trim()}
        </span>
      )}
      {list.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => {
            haptic();
            onPick(m);
          }}
          className={cn(
            "pressable h-10 shrink-0 rounded-full border px-3.5 text-[14px] font-medium",
            m.toLowerCase() === q ? "border-accent bg-accent-soft text-accent-ink" : "border-border bg-surface",
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block px-1 text-[13px] font-semibold tracking-wide text-muted uppercase">{label}</span>
      {children}
      <AnimatePresence initial={false}>
        {(error || hint) && (
          <motion.span
            key={error ?? hint}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className={cn("block overflow-hidden px-1 pt-1.5 text-[13px]", error ? "text-danger" : "text-muted")}
          >
            {error ?? hint}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  );
}
