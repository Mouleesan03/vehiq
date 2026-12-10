import { Suspense } from "react";
import type { Metadata } from "next";
import { config } from "@/lib/config";
import { shopTypeLabel } from "@/lib/labels";
import { AddScreen } from "@/components/vehicle/add-screen";
import { PageTitle } from "@/components/shell/page-title";

export const metadata: Metadata = { title: "Add" };

export default function AddPage() {
  const label = shopTypeLabel();
  return (
    <>
      <PageTitle title={`New ${label.toLowerCase()}`} />
      <Suspense>
        <AddScreen typeLabel={label} types={config.enabledVehicleTypes} defaultType={config.defaultVehicleType} />
      </Suspense>
    </>
  );
}
