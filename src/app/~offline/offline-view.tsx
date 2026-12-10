"use client";

import { useEffect, useState } from "react";
import { BarChart3, Lock, Plus, ScanLine, Search, SearchX, WifiOff } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { AutoLock } from "@/components/shell/auto-lock";
import { VehicleForm } from "@/components/vehicle/vehicle-form";
import { LocalVehicle, useLocalVehicle } from "@/components/vehicle/local-vehicle";
import { SearchView } from "@/app/(app)/search-view";
import { ReportView } from "@/app/(app)/report/report-view";
import { isLockedNow } from "@/lib/auto-lock-script";
import { hasOfflinePin, markActive, verifyOfflinePin } from "@/lib/offline-pin";
import { cn, haptic } from "@/lib/utils";
import { formatPhone, tidyDisplayNumber, withoutProvince, type VehicleTypeValue } from "@/lib/vehicle";

type Props = {
  appName: string;
  shopName: string;
  idleMs: number;
  types: VehicleTypeValue[];
  defaultType: VehicleTypeValue;
  typeLabel: string;
};

export function OfflineView(props: Props) {
  const [path, setPath] = useState<string | null>(null);
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    setPath(location.pathname);
    setLocked(isLockedNow(props.idleMs));
  }, [props.idleMs]);

  if (path === null) return null;

  if (locked) {
    return (
      <OfflineUnlock
        appName={props.appName}
        shopName={props.shopName}
        onUnlock={() => {
          markActive();
          if (path === "/login") {
            const next = new URLSearchParams(location.search).get("next") || "/";
            location.replace(next.startsWith("/") && !next.startsWith("//") ? next : "/");
          } else setLocked(false);
        }}
      />
    );
  }

  const m = path.match(/^\/v\/([^/]+)(\/edit)?\/?$/);
  let screen: React.ReactNode;
  if (m) {
    const n = decodeURIComponent(m[1]);
    screen = m[2] ? <LocalEdit number={n} {...props} /> : <LocalDetails number={n} />;
  } else if (path.startsWith("/add")) {
    const number = new URLSearchParams(location.search).get("number") ?? "";
    screen = (
      <>
        <Title>New {props.typeLabel.toLowerCase()}</Title>
        <VehicleForm
          mode="create"
          typeLabel={props.typeLabel}
          types={props.types}
          initial={{
            vehicleNumber: number ? withoutProvince(tidyDisplayNumber(number)).slice(0, 24) : "",
            customerName: "",
            phone: "",
            vehicleType: props.defaultType,
          }}
        />
      </>
    );
  } else if (path.startsWith("/report")) {
    screen = <ReportView />;
  } else if (path.startsWith("/scan")) {
    screen = (
      <Message
        icon={<WifiOff />}
        title="Scanning needs internet"
        text="You can still search by number, name or phone, and add vehicles — they sync later."
      />
    );
  } else {
    screen = <SearchView />;
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <AutoLock idleMs={props.idleMs} />
      <header className="sticky top-0 z-30 bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="flex h-14 items-center gap-3 px-4">
          <LogoMark className="size-8" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-semibold">{props.shopName}</p>
            <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{props.appName}</p>
          </div>
        </div>
      </header>
      <OfflineBanner />
      <main className="flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))]">{screen}</main>
      <ShellNav path={path} />
    </div>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="px-5 pt-1 pb-3 text-2xl font-semibold tracking-tight">{children}</h1>;
}

function LocalDetails({ number }: { number: string }) {
  const { vehicle, pending, deleted } = useLocalVehicle(number);
  if (vehicle) return <LocalVehicle v={vehicle} pending={pending} />;
  return (
    <Message
      icon={<SearchX />}
      title={deleted ? "Deleted on this phone" : "Not saved on this phone"}
      text={deleted ? "It will be removed from the shop records when the internet is back." : "Connect to the internet to open this vehicle."}
    />
  );
}

function LocalEdit({ number, types, typeLabel }: { number: string } & Props) {
  const { vehicle } = useLocalVehicle(number);
  if (!vehicle) return <LocalDetails number={number} />;
  return (
    <>
      <Title>Edit</Title>
      <VehicleForm
        mode="edit"
        originalNumber={vehicle.vehicleNumber}
        typeLabel={typeLabel}
        types={types.includes(vehicle.vehicleType) ? types : [...types, vehicle.vehicleType]}
        initial={{
          vehicleNumber: vehicle.displayNumber,
          customerName: vehicle.customerName,
          phone: formatPhone(vehicle.phone),
          vehicleType: vehicle.vehicleType,
          model: vehicle.model ?? "",
          notes: vehicle.notes ?? "",
        }}
      />
    </>
  );
}

function Message({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <div className="flex size-16 items-center justify-center rounded-3xl bg-surface-2 text-muted [&_svg]:size-7">{icon}</div>
      <p className="mt-5 text-xl font-semibold">{title}</p>
      <p className="mt-2 text-[15px] text-muted">{text}</p>
      {/* Full page load on purpose: works when offline. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={cn(buttonVariants({ size: "lg" }), "mt-8 w-full max-w-xs")}>
        <Search /> Search vehicles
      </a>
    </div>
  );
}

const TABS = [
  { href: "/", label: "Search", icon: Search, match: (p: string) => p === "/" || p.startsWith("/v/") },
  { href: "/scan", label: "Scan", icon: ScanLine, match: (p: string) => p.startsWith("/scan") },
  { href: "/add", label: "Add", icon: Plus, match: (p: string) => p.startsWith("/add") },
  { href: "/report", label: "Report", icon: BarChart3, match: (p: string) => p.startsWith("/report") },
];

function ShellNav({ path }: { path: string }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="glass flex h-16 items-stretch rounded-[22px] border border-border p-1.5 shadow-soft">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = match(path);
          return (
            <a
              key={href}
              href={href}
              onClick={() => haptic()}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium",
                active ? "bg-accent-soft text-accent-ink" : "text-muted",
              )}
            >
              <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 2} />
              {label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}

/** PIN check on the phone itself, for when the app locked while offline. */
function OfflineUnlock({ appName, shopName, onUnlock }: { appName: string; shopName: string; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const can = hasOfflinePin();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || pin.length < 4 || fails >= 5) return;
    setBusy(true);
    const ok = await verifyOfflinePin(pin);
    setBusy(false);
    if (ok) return onUnlock();
    haptic(30);
    setPin("");
    setFails((f) => f + 1);
    setError(fails + 1 >= 5 ? "Too many tries. Connect to the internet to unlock." : "Wrong PIN");
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+4rem)] text-center">
      <LogoMark className="size-16" />
      <h1 className="mt-4 text-2xl font-semibold">{appName}</h1>
      <p className="text-sm text-muted">{shopName}</p>
      <p className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-[13px] font-medium text-amber-600 dark:text-amber-400">
        <WifiOff className="size-4" /> Offline
      </p>
      {can ? (
        <form onSubmit={submit} className="mt-6 w-full">
          <label className="mb-2 flex items-center justify-center gap-1.5 text-sm text-muted">
            <Lock className="size-4" /> Enter PIN to unlock
          </label>
          <input
            value={pin}
            onChange={(e) => {
              setError("");
              setPin(e.target.value.replace(/\D/g, "").slice(0, 12));
            }}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            aria-label="PIN"
            className="h-16 w-full rounded-[22px] border border-border bg-surface text-center font-mono text-3xl tracking-[0.4em] outline-none focus:border-accent"
          />
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <button
            type="submit"
            disabled={busy || pin.length < 4 || fails >= 5}
            className={cn(buttonVariants({ size: "lg" }), "mt-4 w-full")}
          >
            Unlock
          </button>
        </form>
      ) : (
        <p className="mt-6 text-[15px] text-muted">
          The app is locked. Connect to the internet once and enter your PIN — after that it can unlock offline too.
        </p>
      )}
      <button onClick={() => location.reload()} className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "mt-2 w-full")}>
        Try again online
      </button>
    </main>
  );
}
