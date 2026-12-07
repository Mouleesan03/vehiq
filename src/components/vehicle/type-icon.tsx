import { Bike, Car, CarTaxiFront, Truck, Van, Wrench, type LucideProps } from "lucide-react";
import type { VehicleTypeValue } from "@/lib/vehicle";

const ICONS = {
  BIKE: Bike,
  THREE_WHEELER: CarTaxiFront,
  CAR: Car,
  VAN: Van,
  LORRY: Truck,
  OTHER: Wrench,
} as const;

export function TypeIcon({ type, ...props }: { type: VehicleTypeValue } & LucideProps) {
  const Icon = ICONS[type] ?? Wrench;
  return <Icon {...props} />;
}
