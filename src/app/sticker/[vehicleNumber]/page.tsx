import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { vehicleQrSvg } from "@/lib/qr";
import { getVehicle } from "@/lib/vehicles";
import { StickerActions } from "./sticker-actions";
import { autoLockScript } from "@/lib/auto-lock-script";
import { lockSetting } from "@/lib/session";

export const metadata: Metadata = { title: "Sticker" };

/** "WP BAB-1234" -> ["WP BAB", "1234"], like a two-row bike plate. */
function plateLines(display: string): string[] {
  const m = display.match(/^(.*?\p{L}.*?)[\s-]*(\d{3,4})$/u);
  return m ? [m[1].trim(), m[2]] : [display];
}

export default async function StickerPage({ params }: { params: Promise<{ vehicleNumber: string }> }) {
  const { vehicleNumber } = await params;
  const v = await getVehicle(decodeURIComponent(vehicleNumber));
  if (!v) notFound();
  const qr = await vehicleQrSvg(v.vehicleNumber);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))] print:block print:min-h-0 print:p-0">
      <script dangerouslySetInnerHTML={{ __html: autoLockScript(lockSetting()) }} />
      <style>{`
        @page { size: 62mm 40mm; margin: 0; }
        @media print {
          html, body { background: #fff !important; }
          .sticker { width: 62mm !important; height: 40mm !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; margin: 0 !important; }
        }
      `}</style>
      <p className="no-print mb-4 text-center text-sm text-muted">Preview · 62 × 40 mm label</p>
      <div className="flex flex-1 items-center justify-center print:block">
        <div
          className="sticker flex aspect-[62/40] w-full max-w-[360px] items-center gap-[5%] rounded-xl border border-black/10 bg-white p-[5%] text-black shadow-soft print:break-inside-avoid"
          style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
        >
          <div className="aspect-square h-full shrink-0 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <p className="truncate text-[clamp(10px,3.4vw,14px)] font-bold tracking-wide uppercase">
              {config.shopName}
            </p>
            <p className="mt-[6%] rounded-md border-2 border-black px-1.5 py-1 text-center font-mono text-[clamp(13px,5vw,20px)] leading-[1.1] font-bold tracking-wide whitespace-nowrap">
              {plateLines(v.displayNumber).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </p>
            <p className="mt-[6%] text-[clamp(7px,2.4vw,10px)] text-black/60">Scan for service record</p>
          </div>
        </div>
      </div>
      <StickerActions back={`/v/${encodeURIComponent(v.vehicleNumber)}`} />
    </main>
  );
}
