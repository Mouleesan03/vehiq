import type { Metadata } from "next";
import { config } from "@/lib/config";
import { OfflineView } from "./offline-view";
import { autoLockMs } from "@/lib/session";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return <OfflineView shopName={config.shopName} idleMs={autoLockMs()} />;
}
