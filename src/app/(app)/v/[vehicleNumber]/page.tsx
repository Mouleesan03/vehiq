import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Pencil, Phone, Printer } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Plate } from "@/components/vehicle/plate";
import { TypeIcon } from "@/components/vehicle/type-icon";
import { RecordRecent } from "@/components/vehicle/record-recent";
import { DeleteVehicle } from "@/components/vehicle/delete-vehicle";
import { NotRegistered } from "@/components/vehicle/not-registered";
import { PreferLocal } from "@/components/vehicle/local-vehicle";
import { PageTitle } from "@/components/shell/page-title";
import { config } from "@/lib/config";
import { vehicleQrSvg } from "@/lib/qr";
import { getVehicle } from "@/lib/vehicles";
import { VEHICLE_TYPE_LABEL, formatPhone, whatsappLink } from "@/lib/vehicle";
import { cn } from "@/lib/utils";

type Params = { params: Promise<{ vehicleNumber: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { vehicleNumber } = await params;
  return { title: decodeURIComponent(vehicleNumber) };
}

export default async function VehiclePage({ params }: Params) {
  const { vehicleNumber } = await params;
  const v = await getVehicle(decodeURIComponent(vehicleNumber));

  if (!v) {
    return (
      <PreferLocal number={decodeURIComponent(vehicleNumber)}>
        <PageTitle title="Not found" back="/" />
        <NotRegistered number={decodeURIComponent(vehicleNumber)} />
      </PreferLocal>
    );
  }

  const qr = await vehicleQrSvg(v.vehicleNumber);
  const enc = encodeURIComponent(v.vehicleNumber);

  return (
    <PreferLocal number={v.vehicleNumber}>
      <div className="px-4">
        <RecordRecent vehicle={v} />
        <PageTitle title="" back="/" />

        <section className="flex flex-col items-center pt-1 text-center">
          <Plate number={v.displayNumber} size="lg" />
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent-ink">
            <TypeIcon type={v.vehicleType} className="size-4" />
            {VEHICLE_TYPE_LABEL[v.vehicleType]}
          </p>
          <h1 className="mt-5 text-[26px] leading-tight font-semibold tracking-tight">
            {v.customerName}
          </h1>
          <p className="mt-1 font-mono text-[17px] text-muted">
            {formatPhone(v.phone)}
          </p>
        </section>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <a
            href={`tel:${v.phone}`}
            className={cn(buttonVariants({ size: "lg" }), "h-16 text-[17px]")}
          >
            <Phone /> Call
          </a>
          <a
            href={whatsappLink(v.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ size: "lg" }),
              "h-16 bg-[#25D366] text-[17px] text-[#06210f] shadow-none",
            )}
          >
            <MessageCircle /> WhatsApp
          </a>
        </div>

        <section className="mt-6 flex items-center gap-4 rounded-3xl border border-border bg-surface p-4 shadow-soft">
          <div
            className="size-28 shrink-0 rounded-2xl bg-white p-2.5 [&_svg]:size-full"
            aria-label={`QR code for ${v.displayNumber}`}
            role="img"
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">QR sticker</p>
            <p className="mt-0.5 text-[13px] text-muted">
              Stick it on the {VEHICLE_TYPE_LABEL[v.vehicleType].toLowerCase()}.
              Scan to open this page.
            </p>
            <Link
              href={`/sticker/${enc}`}
              className={cn(
                buttonVariants({ variant: "secondary", size: "sm" }),
                "mt-3",
              )}
            >
              <Printer className="!size-4" /> Print sticker
            </Link>
          </div>
        </section>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <Link
            href={`/v/${enc}/edit`}
            className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}
          >
            <Pencil /> Edit
          </Link>
          <DeleteVehicle
            vehicleNumber={v.vehicleNumber}
            displayNumber={v.displayNumber}
          />
        </div>
        <p className="mt-6 text-center text-xs text-muted">{config.shopName}</p>
      </div>
    </PreferLocal>
  );
}
