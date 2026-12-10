import "server-only";
import { isVehicleType, VEHICLE_TYPES, type VehicleTypeValue } from "./vehicle";

const DEFAULT_ACCENT = "#7C3AED";

function readAccent(): string {
  const v = (process.env.ACCENT_COLOR ?? "").trim();
  // Accept hex (#abc / #aabbcc) or any CSS color name/func, but keep it safe for a style tag.
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
  if (/^(rgb|hsl|oklch)a?\([\d\s.,%/a-z-]+\)$/i.test(v)) return v;
  return DEFAULT_ACCENT;
}

function readDefaultType(): VehicleTypeValue {
  const v = (process.env.DEFAULT_VEHICLE_TYPE ?? "").trim().toUpperCase();
  return isVehicleType(v) ? v : "BIKE";
}

function readEnabledTypes(def: VehicleTypeValue): VehicleTypeValue[] {
  const raw = (process.env.ENABLED_VEHICLE_TYPES ?? "").trim();
  if (!raw) return [def];
  const list = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(isVehicleType);
  const uniq = VEHICLE_TYPES.filter((t) => list.includes(t));
  if (!uniq.length) return [def];
  return uniq.includes(def) ? uniq : [def, ...uniq];
}

/** White text on dark accents, near-black text on light ones (WCAG contrast). */
function accentForeground(color: string): string {
  const m = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return "#ffffff";
  const hex = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  const lum = (hex.match(/../g) as string[])
    .map((x) => parseInt(x, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
  const white = 1.05 / (L + 0.05);
  const dark = (L + 0.05) / 0.0556;
  return white >= dark ? "#ffffff" : "#0b0d12";
}

const defaultVehicleType = readDefaultType();
const accentColor = readAccent();

export const config = {
  appName: process.env.APP_NAME?.trim() || "Vehiq",
  shopName: process.env.SHOP_NAME?.trim() || "My Garage",
  accentColor,
  accentForeground: accentForeground(accentColor),
  defaultVehicleType,
  enabledVehicleTypes: readEnabledTypes(defaultVehicleType),
};

export type PublicConfig = typeof config;
