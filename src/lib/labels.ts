import "server-only";
import { config } from "./config";
import { VEHICLE_TYPE_LABEL } from "./vehicle";

/** "Bike" when the shop only handles one type, otherwise "Vehicle". */
export function shopTypeLabel(): string {
  return config.enabledVehicleTypes.length === 1
    ? VEHICLE_TYPE_LABEL[config.enabledVehicleTypes[0]]
    : "Vehicle";
}
