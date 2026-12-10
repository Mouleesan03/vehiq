"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { ChevronLeft, CloudOff, MessageCircle, Pencil, Phone, Printer, StickyNote, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Plate } from "@/components/vehicle/plate";
import { TypeIcon } from "@/components/vehicle/type-icon";
import { DeleteSheet } from "@/components/vehicle/delete-vehicle";
import { NotRegistered } from "@/components/vehicle/not-registered";
import { useOutbox } from "@/lib/outbox";
import { addRecent } from "@/lib/recent";
import { removeFromIndex, toDTO, useVehicleIndex } from "@/lib/vehicle-index";
import { VEHICLE_TYPE_LABEL, formatPhone, normalizeVehicleNumber, whatsappLink, type VehicleDTO } from "@/lib/vehicle";
import { cn } from "@/lib/utils";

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
  const e = index?.find((x) => x.n === n);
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
    if (remote) addRecent(remote);
    else removeFromIndex(n);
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

function useQrSvg(vehicleNumber: string) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(`${location.origin}/v/${encodeURIComponent(vehicleNumber)}`, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then(setSvg)
      .catch(() => {});
  }, [vehicleNumber]);
  return svg;
}

export function VehicleDetails({ v, pending, shopName }: { v: VehicleDTO; pending: boolean; shopName?: string }) {
  const [del, setDel] = useState<VehicleDTO | null>(null);
  const enc = encodeURIComponent(v.vehicleNumber);
  const qr = useQrSvg(v.vehicleNumber);
  return (
    <div className="px-4">
      <div className="flex h-12 items-center">
        <Link href="/" aria-label="Back" className="pressable -ml-2 flex size-11 items-center justify-center rounded-2xl">
          <ChevronLeft className="size-6" />
        </Link>
      </div>
      <section className="flex flex-col items-center pt-1 text-center">
        <Plate number={v.displayNumber} size="lg" />
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent-ink">
          <TypeIcon type={v.vehicleType} className="size-4" />
          {v.model || VEHICLE_TYPE_LABEL[v.vehicleType]}
        </p>
        <h1 className="mt-5 text-[26px] leading-tight font-semibold tracking-tight">{v.customerName}</h1>
        <p className="mt-1 font-mono text-[17px] text-muted">{formatPhone(v.phone)}</p>
        {pending && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-[13px] font-medium text-amber-600 dark:text-amber-400">
            <CloudOff className="size-4" /> Saved on this phone — not synced yet
          </p>
        )}
      </section>

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <a href={`tel:${v.phone}`} className={cn(buttonVariants({ size: "lg" }), "h-16 text-[17px]")}>
          <Phone /> Call
        </a>
        <a
          href={whatsappLink(v.phone)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: "lg" }), "h-16 bg-[#25D366] text-[17px] text-[#06210f] shadow-none")}
        >
          <MessageCircle /> WhatsApp
        </a>
      </div>

      {v.notes && (
        <section className="mt-6 rounded-3xl border border-border bg-surface p-4 shadow-soft">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">
            <StickyNote className="size-4" /> Notes
          </p>
          <p className="mt-1.5 text-[15px] whitespace-pre-wrap">{v.notes}</p>
        </section>
      )}

      <section className="mt-6 flex items-center gap-4 rounded-3xl border border-border bg-surface p-4 shadow-soft">
        <div
          className="size-28 shrink-0 rounded-2xl bg-white p-2.5 [&_svg]:size-full"
          aria-label={`QR code for ${v.displayNumber}`}
          role="img"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">QR sticker</p>
          <p className="mt-0.5 text-[13px] text-muted">
            Stick it on the {VEHICLE_TYPE_LABEL[v.vehicleType].toLowerCase()}. Scan to open this page.
          </p>
          <Link href={`/sticker/${enc}`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-3")}>
            <Printer className="!size-4" /> Print sticker
          </Link>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <Link href={`/v/${enc}/edit`} className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
          <Pencil /> Edit
        </Link>
        <Button variant="danger-soft" size="lg" onClick={() => setDel(v)}>
          <Trash2 /> Delete
        </Button>
      </div>
      {shopName && <p className="mt-6 text-center text-xs text-muted">{shopName}</p>}
      <DeleteSheet
        target={del}
        onClose={() => setDel(null)}
        afterDelete={() => (navigator.onLine ? history.back() : window.location.replace("/"))}
      />
    </div>
  );
}

/** Kept for the offline page. */
export function LocalVehicle({ v, pending }: { v: VehicleDTO; pending: boolean }) {
  return <VehicleDetails v={v} pending={pending} />;
}
