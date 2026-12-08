"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { removeVehicle } from "@/lib/outbox";
import { addRecent, removeRecent, useRecent } from "@/lib/recent";
import { readIndex, toDTO, upsertIndex } from "@/lib/vehicle-index";
import { haptic } from "@/lib/utils";

type Target = { vehicleNumber: string; displayNumber: string };

/** Confirm sheet + optimistic delete that also works offline (queued until online). */
export function DeleteSheet({
  target,
  onClose,
  afterDelete,
}: {
  target: Target | null;
  onClose: () => void;
  afterDelete?: () => void;
}) {
  const recent = useRecent();

  const confirm = async () => {
    if (!target) return;
    const { vehicleNumber, displayNumber } = target;
    haptic(20);
    onClose();
    // Optimistic: drop it from this phone right away.
    const snapshot =
      recent.find((r) => r.vehicleNumber === vehicleNumber) ??
      (() => {
        const e = readIndex()?.find((x) => x.n === vehicleNumber);
        return e ? toDTO(e) : undefined;
      })();
    removeRecent(vehicleNumber);
    afterDelete?.();
    const res = await removeVehicle(vehicleNumber, displayNumber);
    if (!res.ok) {
      if (snapshot) {
        addRecent(snapshot);
        upsertIndex(snapshot);
      }
      toast.error(res.error ?? "Couldn't delete");
    } else if (res.local) {
      toast.success(`${displayNumber} deleted on this phone`, { description: "It will sync when the internet is back." });
    } else {
      toast.success(`${displayNumber} deleted`);
    }
  };

  return (
    <Drawer open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <div className="mx-auto flex size-14 items-center justify-center rounded-3xl bg-danger/10 text-danger">
          <Trash2 className="size-6" />
        </div>
        <DrawerTitle className="mt-4 text-center text-xl font-semibold">Delete {target?.displayNumber}?</DrawerTitle>
        <DrawerDescription className="mt-1 text-center text-[15px] text-muted">
          The customer details will be removed. This can&apos;t be undone.
        </DrawerDescription>
        <Button variant="danger" size="lg" className="mt-6 w-full" onClick={confirm}>
          <Trash2 /> Delete
        </Button>
        <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={onClose}>
          Cancel
        </Button>
      </DrawerContent>
    </Drawer>
  );
}

export function DeleteVehicle({ vehicleNumber, displayNumber }: Target) {
  const router = useRouter();
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <>
      <Button variant="danger-soft" size="lg" onClick={() => setTarget({ vehicleNumber, displayNumber })}>
        <Trash2 /> Delete
      </Button>
      <DeleteSheet
        target={target}
        onClose={() => setTarget(null)}
        afterDelete={() => (navigator.onLine ? router.replace("/") : window.location.replace("/"))}
      />
    </>
  );
}
