"use client";

import { useSearchParams } from "next/navigation";
import { tidyDisplayNumber, withoutProvince, type VehicleTypeValue } from "@/lib/vehicle";
import { VehicleForm } from "./vehicle-form";

/** The Add form, reading ?number= on the phone so the page itself can be static (opens instantly). */
export function AddScreen({
  typeLabel,
  types,
  defaultType,
}: {
  typeLabel: string;
  types: VehicleTypeValue[];
  defaultType: VehicleTypeValue;
}) {
  const number = useSearchParams().get("number") ?? "";
  return (
    <VehicleForm
      key={number}
      mode="create"
      typeLabel={typeLabel}
      types={types}
      initial={{
        vehicleNumber: number ? withoutProvince(tidyDisplayNumber(number)).slice(0, 24) : "",
        customerName: "",
        phone: "",
        vehicleType: defaultType,
      }}
    />
  );
}
