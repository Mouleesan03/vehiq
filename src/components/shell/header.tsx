"use client";

import { useState, useTransition } from "react";
import { Ellipsis, Loader2, LogOut } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { logout } from "@/app/login/actions";
import { clearRecent } from "@/lib/recent";
import { clearIndex } from "@/lib/vehicle-index";
import { forgetOfflinePin } from "@/lib/offline-pin";
import { clearPhoneBackup } from "@/lib/phone-backup";
import { ThemeSwitch } from "./theme-switch";

export function Header({ appName, shopName }: { appName: string; shopName: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  return (
    <header className="no-print sticky top-0 z-30 bg-bg/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 px-4">
        <LogoMark className="size-8" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px] font-semibold tracking-tight">{shopName}</p>
          <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{appName}</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          aria-label="Menu"
          className="pressable -mr-2 flex size-12 items-center justify-center rounded-2xl text-muted"
        >
          <Ellipsis className="size-6" />
        </button>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerTitle className="text-lg font-semibold">{shopName}</DrawerTitle>
          <DrawerDescription className="mt-1 text-sm text-muted">
            Signed in as owner on this device.
          </DrawerDescription>
          <div className="mt-6">
            <ThemeSwitch />
          </div>
          <Button
            variant="danger-soft"
            size="lg"
            className="mt-6 w-full"
            disabled={pending}
            onClick={() =>
              start(async () => {
                // Forget customer data cached on this device.
                clearRecent();
                clearIndex();
                forgetOfflinePin();
                await clearPhoneBackup();
                try {
                  sessionStorage.clear();
                  navigator.serviceWorker?.controller?.postMessage({ type: "VEHIQ_CLEAR" });
                } catch {}
                await logout();
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <LogOut />}
            Log out
          </Button>
          <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <p className="mt-4 text-center text-xs text-muted">{appName}</p>
        </DrawerContent>
      </Drawer>
    </header>
  );
}
