import { config } from "@/lib/config";
import { Header } from "@/components/shell/header";
import { TabBar } from "@/components/shell/tab-bar";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { InstallPrompt } from "@/components/shell/install-prompt";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <Header appName={config.appName} shopName={config.shopName} />
      <OfflineBanner />
      <main className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</main>
      <InstallPrompt appName={config.appName} />
      <TabBar />
    </div>
  );
}
