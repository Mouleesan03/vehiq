import type { Metadata } from "next";
import { config } from "@/lib/config";
import { DAILY_LOCK, lockSetting, safeNext } from "@/lib/session";
import { LogoMark } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; locked?: string }>;
}) {
  const { next, locked } = await searchParams;
  const lock = lockSetting();
  const notice =
    locked !== "1" ? undefined : lock === DAILY_LOCK ? "New day — enter your PIN" : lock > 0 ? `Locked after ${Math.round(lock / 60000)} min without use` : undefined;
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-[480px] flex-col px-6 pt-[calc(env(safe-area-inset-top)+7vh)] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[55vh] bg-[radial-gradient(60%_55%_at_50%_0%,var(--accent-soft),transparent)]"
      />
      <div className="flex flex-col items-center text-center">
        <LogoMark className="size-16 shadow-[0_12px_36px_-6px_var(--accent-glow)]" />
        <h1 className="mt-4 text-[26px] font-semibold tracking-tight">{config.appName}</h1>
        <p className="text-[15px] text-muted">{config.shopName}</p>
      </div>
      <LoginForm
        next={safeNext(next)}
        lockedNotice={notice}
      />
    </main>
  );
}
