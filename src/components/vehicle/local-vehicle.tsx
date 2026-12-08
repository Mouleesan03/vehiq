"use client";

import { useState } from "react";
import { ChevronLeft, CloudOff, MessageCircle, Pencil, Phone, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Plate } from "@/components/vehicle/plate";
import { TypeIcon } from "@/components/vehicle/type-icon";
import { DeleteSheet } from "@/components/vehicle/delete-vehicle";
import { useOutbox } from "@/lib/outbox";
import { toDTO, useVehicleIndex } from "@/lib/vehicle-index";
import { VEHICLE_TYPE_LABEL, formatPhone, normalizeVehicleNumber, whatsappLink, type VehicleDTO } from "@/lib/vehicle";
import { cn } from "@/lib/utils";

/** The newest details this phone has for a number: queued change first, then the saved list. */
export function useLocalVehicle(number: string): { vehicle: VehicleDTO | null; pending: boolean; deleted: boolean } {
  const n = normalizeVehicleNumber(number);
  const outbox = useOutbox();
  const index = useVehicleIndex();
  const ops = outbox.filter((o) => o.number === n);
  const last = ops[ops.length - 1];
  if (last?.kind === "delete") return { vehicle: null, pending: true, deleted: true };
  if (last?.vehicle) return { vehicle: last.vehicle, pending: true, deleted: false };
  const e = index?.find((x) => x.n === n);
  return { vehicle: e ? toDTO(e) : null, pending: false, deleted: false };
}

/** Vehicle details rendered on the phone (offline, or while a change waits to sync). */
export function LocalVehicle({ v, pending }: { v: VehicleDTO; pending: boolean }) {
  const [del, setDel] = useState<VehicleDTO | null>(null);
  const enc = encodeURIComponent(v.vehicleNumber);
  return (
    <div className="px-4">
      <div className="flex h-12 items-center">
        {/* Full page load on purpose: works when offline. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" aria-label="Back" className="pressable -ml-2 flex size-11 items-center justify-center rounded-2xl">
          <ChevronLeft className="size-6" />
        </a>
      </div>
      <section className="flex flex-col items-center pt-1 text-center">
        <Plate number={v.displayNumber} size="lg" />
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent-ink">
          <TypeIcon type={v.vehicleType} className="size-4" />
          {VEHICLE_TYPE_LABEL[v.vehicleType]}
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

      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <a href={`/v/${enc}/edit`} className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
          <Pencil /> Edit
        </a>
        <Button variant="danger-soft" size="lg" onClick={() => setDel(v)}>
          <Trash2 /> Delete
        </Button>
      </div>
      <DeleteSheet target={del} onClose={() => setDel(null)} afterDelete={() => window.location.replace("/")} />
    </div>
  );
}

/**
 * On the server-rendered vehicle page: if this phone has a newer, unsynced
 * change for the vehicle, show that instead of the (older) server copy.
 */
export function PreferLocal({ number, children }: { number: string; children: React.ReactNode }) {
  const { vehicle, pending } = useLocalVehicle(number);
  if (pending && vehicle) return <LocalVehicle v={vehicle} pending />;
  return <>{children}</>;
}
