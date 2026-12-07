import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";

export async function vehicleUrl(vehicleNumber: string): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/v/${encodeURIComponent(vehicleNumber)}`;
}

export async function vehicleQrSvg(vehicleNumber: string): Promise<string> {
  return QRCode.toString(await vehicleUrl(vehicleNumber), {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}
