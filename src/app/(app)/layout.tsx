import { config } from "@/lib/config";
import { Header } from "@/components/shell/header";
import { TabBar } from "@/components/shell/tab-bar";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { InstallPrompt } from "@/components/shell/install-prompt";
import { AutoLock } from "@/components/shell/auto-lock";
import { autoLockScript } from "@/lib/auto-lock-script";
import { lockSetting } from "@/lib/session";
import { MotionProvider } from "@/components/shell/motion-provider";
import { AutoBackup } from "@/components/shell/auto-backup";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const idleMs = lockSetting();
  return (
    <MotionProvider>
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
        {/* Locks before paint if the app sat unused (also for pages served from the offline cache). */}
        <script dangerouslySetInnerHTML={{ __html: autoLockScript(idleMs) }} />
        <AutoLock idleMs={idleMs} />
        <AutoBackup />
        <Header appName={config.appName} shopName={config.shopName} />
        <OfflineBanner />
        <main className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))]">
          {children}
        </main>
        <InstallPrompt appName={config.appName} />
        <TabBar />
      </div>
    </MotionProvider>
  );
}
