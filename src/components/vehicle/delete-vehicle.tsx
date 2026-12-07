"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { deleteVehicle } from "@/lib/actions";
import { addRecent, removeRecent, useRecent } from "@/lib/recent";
import { haptic } from "@/lib/utils";

export function DeleteVehicle({ vehicleNumber, displayNumber }: { vehicleNumber: string; displayNumber: string }) {
  const router = useRouter();
  const recent = useRecent();
  const [open, setOpen] = useState(false);

  const confirm = async () => {
    haptic(20);
    setOpen(false);
    // Optimistic: leave the page and drop it from recents right away.
    const snapshot = recent.find((r) => r.vehicleNumber === vehicleNumber);
    removeRecent(vehicleNumber);
    router.replace("/");
    const res = await deleteVehicle(vehicleNumber);
    if (res.ok) {
      toast.success(`${displayNumber} deleted`);
    } else {
      if (snapshot) addRecent(snapshot);
      toast.error(res.error ?? "Couldn't delete");
    }
  };

  return (
    <>
      <Button variant="danger-soft" size="lg" onClick={() => setOpen(true)}>
        <Trash2 /> Delete
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <div className="mx-auto flex size-14 items-center justify-center rounded-3xl bg-danger/10 text-danger">
            <Trash2 className="size-6" />
          </div>
          <DrawerTitle className="mt-4 text-center text-xl font-semibold">Delete {displayNumber}?</DrawerTitle>
          <DrawerDescription className="mt-1 text-center text-[15px] text-muted">
            The customer details will be removed. This can&apos;t be undone.
          </DrawerDescription>
          <Button variant="danger" size="lg" className="mt-6 w-full" onClick={confirm}>
            Delete
          </Button>
          <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </DrawerContent>
      </Drawer>
    </>
  );
}
