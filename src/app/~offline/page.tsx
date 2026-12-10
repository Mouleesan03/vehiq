import type { Metadata } from "next";
import { config } from "@/lib/config";
import { shopTypeLabel } from "@/lib/labels";
import { lockSetting } from "@/lib/session";
import { OfflineView } from "./offline-view";

export const metadata: Metadata = { title: "Offline" };

/**
 * The service worker shows this page for any screen that can't load without
 * internet. It reads the real address and renders that screen from the phone's data.
 */
export default function OfflinePage() {
  return (
    <OfflineView
      appName={config.appName}
      shopName={config.shopName}
      idleMs={lockSetting()}
      types={config.enabledVehicleTypes}
      defaultType={config.defaultVehicleType}
      typeLabel={shopTypeLabel()}
    />
  );
}
