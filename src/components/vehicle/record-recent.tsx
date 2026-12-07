"use client";

import { useEffect } from "react";
import { addRecent } from "@/lib/recent";
import type { VehicleDTO } from "@/lib/vehicle";

export function RecordRecent({ vehicle }: { vehicle: VehicleDTO }) {
  useEffect(() => {
    addRecent(vehicle);
  }, [vehicle]);
  return null;
}
