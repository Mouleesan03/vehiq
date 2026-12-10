"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, CloudOff, Copy, MessageCircle, MessageSquare, Pencil, Phone, StickyNote, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Plate } from "@/components/vehicle/plate";
import { TypeIcon } from "@/components/vehicle/type-icon";
import { DeleteSheet } from "@/components/vehicle/delete-vehicle";
import { NotRegistered } from "@/components/vehicle/not-registered";
import { useOutbox } from "@/lib/outbox";
import { addRecent, removeRecent } from "@/lib/recent";
import { removeFromIndex, toDTO, useVehicleIndex } from "@/lib/vehicle-index";
import { VEHICLE_TYPE_LABEL, formatPhone, normalizeVehicleNumber, whatsappLink, withoutProvince, type VehicleDTO } from "@/lib/vehicle";
import { cn, haptic } from "@/lib/utils";

/** The newest details this phone has for a number: queued change first, then the saved list. */
export function useLocalVehicle(number: string): {
  vehicle: VehicleDTO | null;
  pending: boolean;
  deleted: boolean;
  indexReady: boolean;
} {
  const n = normalizeVehicleNumber(number);
  const outbox = useOutbox();
  const index = useVehicleIndex();
  const ops = outbox.filter((o) => o.number === n);
  const last = ops[ops.length - 1];
  if (last?.kind === "delete") return { vehicle: null, pending: true, deleted: true, indexReady: !!index };
  if (last?.vehicle) return { vehicle: last.vehicle, pending: true, deleted: false, indexReady: !!index };
  const short = normalizeVehicleNumber(withoutProvince(n));
  const e = index?.find((x) => x.n === n) ?? index?.find((x) => x.n === short);
  return { vehicle: e ? toDTO(e) : null, pending: false, deleted: false, indexReady: !!index };
}

/**
 * Shows a vehicle at once from the phone's saved list, then checks the server
 * in the background and updates if anything changed.
 */
export function useVehicle(number: string) {
  const local = useLocalVehicle(number);
  const n = normalizeVehicleNumber(number);
  const [remote, setRemote] = useState<VehicleDTO | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    if (!navigator.onLine) return;
    fetch(`/api/vehicles/${encodeURIComponent(n)}`, { cache: "no-store" })
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 401) {
          location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
          return;
        }
        if (r.status === 404) return setRemote(null);
        if (!r.ok) return;
        const { vehicle } = (await r.json()) as { vehicle: VehicleDTO };
        if (!cancelled) setRemote(vehicle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [n]);

  // Keep the phone's list in step with what the server said (unless a change is waiting to sync).
  useEffect(() => {
    if (local.pending || remote === undefined) return;
    if (remote) {
      addRecent(remote);
      // Opened with an old number (e.g. with the province code): show the current one in the address bar.
      if (remote.vehicleNumber !== n) history.replaceState(history.state, "", `/v/${encodeURIComponent(remote.vehicleNumber)}`);
    }
    else {
      removeFromIndex(n);
      removeRecent(n);
    }
  }, [remote, local.pending, n]);

  const vehicle = local.pending ? local.vehicle : remote === undefined ? local.vehicle : remote;
  const settled = remote !== undefined || local.pending || (local.indexReady && typeof navigator !== "undefined" && !navigator.onLine);
  return { vehicle, pending: local.pending, deleted: local.deleted, loading: !vehicle && !settled };
}

/** Vehicle details screen (online or offline). */
export function VehicleScreen({ number, shopName }: { number: string; shopName?: string }) {
  const { vehicle, pending, deleted, loading } = useVehicle(number);
  if (vehicle) return <VehicleDetails v={vehicle} pending={pending} shopName={shopName} />;
  if (loading) return <DetailsSkeleton />;
  if (deleted) {
    return (
      <div className="px-4 pt-10 text-center">
        <p className="text-xl font-semibold">Deleted on this phone</p>
        <p className="mt-1 text-[15px] text-muted">It will be removed from the records when the internet is back.</p>
      </div>
    );
  }
  return <NotRegistered number={number} />;
}

function DetailsSkeleton() {
  return (
    <div className="px-4 pt-12">
      <div className="flex flex-col items-center">
        <Skeleton className="h-[62px] w-64 rounded-2xl" />
        <Skeleton className="mt-4 h-6 w-20 rounded-full" />
        <Skeleton className="mt-5 h-7 w-48" />
        <Skeleton className="mt-2 h-5 w-32" />
      </div>
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <Skeleton className="h-16 rounded-2xl" />
        <Skeleton className="h-16 rounded-2xl" />
      </div>
    </div>
  );
}

export function VehicleDetails({ v, pending, shopName }: { v: VehicleDTO; pending: boolean; shopName?: string }) {
  const [del, setDel] = useState<VehicleDTO | null>(null);
  const enc = encodeURIComponent(v.vehicleNumber);
  const copyPhone = async () => {
    haptic();
    try {
      await navigator.clipboard.writeText(formatPhone(v.phone).replace(/\s/g, ""));
      toast.success("Number copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };
  return (
    <div className="px-4">
      {/* Top bar: big back target, edit within thumb reach */}
      <div className="flex h-14 items-center justify-between">
        <Link
          href="/"
          aria-label="Back"
          className="pressable -ml-2 flex h-12 items-center gap-0.5 rounded-2xl pr-3 pl-1 text-[16px] font-medium text-accent-ink"
        >
          <ChevronLeft className="size-6" /> Back
        </Link>
        <Link
          href={`/v/${enc}/edit`}
          className="pressable flex h-11 items-center gap-1.5 rounded-full bg-surface-2 px-4 text-[15px] font-semibold"
        >
          <Pencil className="size-4" /> Edit
        </Link>
      </div>

      {/* Who + which bike */}
      <section className="flex flex-col items-center pt-2 text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-accent-soft text-[28px] font-bold text-accent-ink">
          {initials(v.customerName) || "?"}
        </span>
        <h1 className="mt-3 text-[26px] leading-tight font-semibold tracking-tight">{v.customerName}</h1>
        <div className="mt-3">
          <Plate number={v.displayNumber} size="md" />
        </div>
        {pending && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-[13px] font-medium text-amber-600 dark:text-amber-400">
            <CloudOff className="size-4" /> Saved on this phone — not synced yet
          </p>
        )}
      </section>

      {/* Big, thumb-sized actions like the phone's contact screen */}
      <div className="mt-6 grid grid-cols-3 gap-2.5">
        <ActionButton href={`tel:${v.phone}`} label="Call" className="bg-accent text-accent-fg">
          <Phone className="size-6" />
        </ActionButton>
        <ActionButton
          href={whatsappLink(v.phone)}
          external
          label="WhatsApp"
          className="bg-[#25D366] text-[#06210f]"
        >
          <MessageCircle className="size-6" />
        </ActionButton>
        <ActionButton href={`sms:${v.phone}`} label="Message" className="bg-surface-2 text-fg">
          <MessageSquare className="size-6" />
        </ActionButton>
      </div>

      {/* Details */}
      <section className="mt-5 divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface shadow-soft">
        <div className="flex items-center pr-2">
          <a href={`tel:${v.phone}`} className="pressable flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4">
            <Phone className="size-5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-medium text-muted">Mobile</span>
              <span className="block font-mono text-[18px] font-semibold tracking-wide">{formatPhone(v.phone)}</span>
            </span>
          </a>
          <button
            type="button"
            onClick={copyPhone}
            aria-label="Copy number"
            className="pressable flex size-11 items-center justify-center rounded-full text-muted"
          >
            <Copy className="size-5" />
          </button>
        </div>
        <InfoRow icon={<TypeIcon type={v.vehicleType} className="size-5" />} label={`${VEHICLE_TYPE_LABEL[v.vehicleType]} model`}>
          {v.model || <span className="text-muted">Not added</span>}
        </InfoRow>
        {v.addedAt ? (
          <InfoRow icon={<CalendarDays className="size-5" />} label="Customer since">
            {new Date(v.addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          </InfoRow>
        ) : null}
        <Link href={`/v/${enc}/edit`} className="pressable block">
          <InfoRow icon={<StickyNote className="size-5" />} label="Notes">
            {v.notes ? (
              <span className="whitespace-pre-wrap">{v.notes}</span>
            ) : (
              <span className="text-accent-ink">+ Add a note</span>
            )}
          </InfoRow>
        </Link>
      </section>

      {/* Delete kept small and apart so it isn't tapped by mistake */}
      <button
        type="button"
        onClick={() => setDel(v)}
        className="pressable mx-auto mt-8 flex h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-danger"
      >
        <Trash2 className="size-4" /> Delete this {VEHICLE_TYPE_LABEL[v.vehicleType].toLowerCase()}
      </button>
      {shopName && <p className="mt-4 text-center text-xs text-muted">{shopName}</p>}
      <DeleteSheet
        target={del}
        onClose={() => setDel(null)}
        afterDelete={() => (navigator.onLine ? history.back() : window.location.replace("/"))}
      />
    </div>
  );
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

function ActionButton({
  href,
  label,
  external,
  className,
  children,
}: {
  href: string;
  label: string;
  external?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      onClick={() => haptic()}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "pressable flex h-[76px] flex-col items-center justify-center gap-1 rounded-2xl text-[14px] font-semibold",
        className,
      )}
    >
      {children}
      {label}
    </a>
  );
}

function InfoRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span className="mt-0.5 shrink-0 text-muted">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-medium text-muted">{label}</span>
        <span className="block text-[16px]">{children}</span>
      </span>
    </div>
  );
}

/** Kept for the offline page. */
export function LocalVehicle({ v, pending }: { v: VehicleDTO; pending: boolean }) {
  return <VehicleDetails v={v} pending={pending} />;
}
