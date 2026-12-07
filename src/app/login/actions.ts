"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  createSessionToken,
  safeNext,
  sessionConfigured,
} from "@/lib/session";

const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60 * 1000;

export type LoginState = { error?: string; lockedUntil?: number } | undefined;

async function clientKey(): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return `ip:${ip}`;
}

function lockMessage(until: Date) {
  const mins = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60000));
  return `Too many wrong tries. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  try {
    return await attemptLogin(formData);
  } catch (e) {
    // redirect() throws on purpose — let Next handle it.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error("login failed", e);
    return { error: "Can't reach the server. Check your connection and try again." };
  }
}

async function attemptLogin(formData: FormData): Promise<LoginState> {
  const pin = String(formData.get("pin") ?? "");
  const next = safeNext(formData.get("next"));
  const hash = process.env.ADMIN_PIN_HASH;

  if (!hash || !sessionConfigured()) {
    return { error: "App is not set up yet: ADMIN_PIN_HASH / SESSION_SECRET missing." };
  }
  if (!pin) return { error: "Enter your PIN." };

  const key = await clientKey();
  const now = new Date();
  const attempt = await db.loginAttempt.findUnique({ where: { key } });
  if (attempt?.lockedUntil && attempt.lockedUntil > now) {
    return { error: lockMessage(attempt.lockedUntil), lockedUntil: attempt.lockedUntil.getTime() };
  }

  const valid = await bcrypt.compare(pin, hash);

  if (!valid) {
    // Start a fresh count if the previous lock has expired.
    const prevFailures = attempt?.lockedUntil && attempt.lockedUntil <= now ? 0 : attempt?.failures ?? 0;
    const failures = prevFailures + 1;
    const lockedUntil = failures >= MAX_FAILURES ? new Date(now.getTime() + LOCK_MS) : null;
    await db.loginAttempt.upsert({
      where: { key },
      create: { key, failures, lockedUntil },
      update: { failures, lockedUntil },
    });
    if (lockedUntil) return { error: lockMessage(lockedUntil), lockedUntil: lockedUntil.getTime() };
    const left = MAX_FAILURES - failures;
    return { error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` };
  }

  if (attempt) await db.loginAttempt.delete({ where: { key } }).catch(() => {});

  const token = await createSessionToken();
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect(next);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
