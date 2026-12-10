import type { Metadata } from "next";
import { config } from "@/lib/config";
import { shopTypeLabel } from "@/lib/labels";
import { EditScreen } from "@/components/vehicle/edit-screen";

export const metadata: Metadata = { title: "Edit" };

export default async function EditPage({ params }: { params: Promise<{ vehicleNumber: string }> }) {
  const { vehicleNumber } = await params;
  return (
    <EditScreen
      number={decodeURIComponent(vehicleNumber)}
      typeLabel={shopTypeLabel()}
      types={config.enabledVehicleTypes}
    />
  );
}
