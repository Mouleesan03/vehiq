import type { Metadata } from "next";
import { config } from "@/lib/config";
import { shopTypeLabel } from "@/lib/labels";
import { tidyDisplayNumber, withoutProvince } from "@/lib/vehicle";
import { VehicleForm } from "@/components/vehicle/vehicle-form";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Add" };

export default async function AddPage({ searchParams }: { searchParams: Promise<{ number?: string }> }) {
  const { number } = await searchParams;
  const label = shopTypeLabel();
  return (
    <>
      <PageTitle title={`New ${label.toLowerCase()}`} />
      <VehicleForm
        key={number ?? ""}
        mode="create"
        typeLabel={label}
        types={config.enabledVehicleTypes}
        initial={{
          vehicleNumber: number ? withoutProvince(tidyDisplayNumber(number)).slice(0, 24) : "",
          customerName: "",
          phone: "",
          vehicleType: config.defaultVehicleType,
        }}
      />
    </>
  );
}
