import type { Metadata } from "next";
import { VehicleScreen } from "@/components/vehicle/local-vehicle";
import { config } from "@/lib/config";

type Params = { params: Promise<{ vehicleNumber: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { vehicleNumber } = await params;
  return { title: decodeURIComponent(vehicleNumber) };
}

// No database wait here: the screen shows the phone's copy at once and refreshes from the server.
export default async function VehiclePage({ params }: Params) {
  const { vehicleNumber } = await params;
  return <VehicleScreen number={decodeURIComponent(vehicleNumber)} shopName={config.shopName} />;
}
