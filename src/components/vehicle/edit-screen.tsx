"use client";

import { PageTitle } from "@/components/shell/page-title";
import { Skeleton } from "@/components/ui/skeleton";
import { VehicleForm } from "@/components/vehicle/vehicle-form";
import { NotRegistered } from "@/components/vehicle/not-registered";
import { useVehicle } from "@/components/vehicle/local-vehicle";
import { formatPhone, type VehicleTypeValue } from "@/lib/vehicle";

/** Edit form filled at once from the phone's copy of the vehicle. */
export function EditScreen({
  number,
  typeLabel,
  types,
}: {
  number: string;
  typeLabel: string;
  types: VehicleTypeValue[];
}) {
  const { vehicle: v, loading } = useVehicle(number);
  if (!v) {
    return loading ? (
      <div className="space-y-5 px-4 pt-14">
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-14 rounded-2xl" />
        <Skeleton className="h-14 rounded-2xl" />
      </div>
    ) : (
      <NotRegistered number={number} />
    );
  }
  return (
    <>
      <PageTitle title="Edit" back={`/v/${encodeURIComponent(v.vehicleNumber)}`} />
      <VehicleForm
        // Re-fill the form if the server copy arrives with different details.
        key={`${v.vehicleNumber}|${v.customerName}|${v.phone}|${v.model ?? ""}|${v.notes ?? ""}`}
        mode="edit"
        originalNumber={v.vehicleNumber}
        typeLabel={typeLabel}
        types={types.includes(v.vehicleType) ? types : [...types, v.vehicleType]}
        initial={{
          vehicleNumber: v.displayNumber,
          customerName: v.customerName,
          phone: formatPhone(v.phone),
          vehicleType: v.vehicleType,
          model: v.model ?? "",
          notes: v.notes ?? "",
        }}
      />
    </>
  );
}
