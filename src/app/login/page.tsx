import type { Metadata } from "next";
import { config } from "@/lib/config";
import { safeNext } from "@/lib/session";
import { LogoMark } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <main className="relative mx-auto flex min-h-dvh max-w-[480px] flex-col px-6 pt-[calc(env(safe-area-inset-top)+12vh)] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[55vh] bg-[radial-gradient(60%_55%_at_50%_0%,var(--accent-soft),transparent)]"
      />
      <div className="flex flex-col items-center text-center">
        <LogoMark className="size-16 rounded-[18px] shadow-[0_10px_30px_-4px_var(--accent-glow)]" />
        <h1 className="mt-6 text-[32px] font-semibold tracking-tight">{config.appName}</h1>
        <p className="mt-1 text-[15px] text-muted">{config.shopName}</p>
      </div>
      <LoginForm next={safeNext(next)} />
      <p className="mt-auto pt-10 text-center text-xs text-muted">Owner access only</p>
    </main>
  );
}
