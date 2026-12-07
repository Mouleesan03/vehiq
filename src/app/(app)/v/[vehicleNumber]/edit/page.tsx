import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { config } from "@/lib/config";
import { shopTypeLabel } from "@/lib/labels";
import { getVehicle } from "@/lib/vehicles";
import { formatPhone } from "@/lib/vehicle";
import { VehicleForm } from "@/components/vehicle/vehicle-form";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Edit" };

export default async function EditPage({ params }: { params: Promise<{ vehicleNumber: string }> }) {
  const { vehicleNumber } = await params;
  const v = await getVehicle(decodeURIComponent(vehicleNumber));
  if (!v) notFound();
  const types = config.enabledVehicleTypes.includes(v.vehicleType)
    ? config.enabledVehicleTypes
    : [...config.enabledVehicleTypes, v.vehicleType];
  return (
    <>
      <PageTitle title="Edit" back={`/v/${encodeURIComponent(v.vehicleNumber)}`} />
      <VehicleForm
        mode="edit"
        originalNumber={v.vehicleNumber}
        typeLabel={shopTypeLabel()}
        types={types}
        initial={{
          vehicleNumber: v.displayNumber,
          customerName: v.customerName,
          phone: formatPhone(v.phone),
          vehicleType: v.vehicleType,
        }}
      />
    </>
  );
}
