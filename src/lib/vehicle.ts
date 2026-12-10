// Shared (client + server) vehicle helpers. No server-only imports here.

export const VEHICLE_TYPES = [
  "BIKE",
  "THREE_WHEELER",
  "CAR",
  "VAN",
  "LORRY",
  "OTHER",
] as const;
export type VehicleTypeValue = (typeof VEHICLE_TYPES)[number];

export const VEHICLE_TYPE_LABEL: Record<VehicleTypeValue, string> = {
  BIKE: "Bike",
  THREE_WHEELER: "Three-wheeler",
  CAR: "Car",
  VAN: "Van",
  LORRY: "Lorry",
  OTHER: "Vehicle",
};

export function isVehicleType(v: unknown): v is VehicleTypeValue {
  return typeof v === "string" && (VEHICLE_TYPES as readonly string[]).includes(v);
}

/** "wp bab-1234" -> "WPBAB1234" */
export function normalizeVehicleNumber(input: string): string {
  return input
    .normalize("NFC")
    .toUpperCase()
    .replace(/[\s\-–—_.·/]+/g, "");
}

/** Letters (any script, incl. Sinhala "ශ්‍රී"), combining marks and digits. */
export const VEHICLE_NUMBER_RE = /^[\p{L}\p{M}\p{N}‍]{2,14}$/u;

/** Tidy what the owner typed for display: uppercase, single spaces. */
export function tidyDisplayNumber(input: string): string {
  return input.normalize("NFC").toUpperCase().trim().replace(/\s+/g, " ");
}

/**
 * Sri Lankan mobile: 07XXXXXXXX, 7XXXXXXXX, +947XXXXXXXX or 947XXXXXXXX
 * (spaces/dashes allowed). Returns "+947XXXXXXXX" or null.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let m = digits.match(/^(?:\+94|0094|94)(7\d{8})$/);
  if (!m) m = digits.match(/^0?(7\d{8})$/);
  return m ? `+94${m[1]}` : null;
}

/** "+94771234567" -> "077 123 4567" */
export function formatPhone(stored: string): string {
  const m = stored.match(/^\+94(7\d)(\d{3})(\d{4})$/);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : stored;
}

/** wa.me wants digits only, with country code. */
export function whatsappLink(stored: string): string {
  return `https://wa.me/${stored.replace(/\D/g, "")}`;
}

/** Digits a search term would match inside a stored "+947..." phone. */
export function phoneSearchDigits(input: string): string {
  const t = input.trim();
  let d = t.replace(/\D/g, "");
  if (d.startsWith("0094")) d = d.slice(4);
  else if (d.startsWith("94") && (t.startsWith("+") || d.length > 9)) d = d.slice(2);
  else if (d.startsWith("0")) d = d.slice(1);
  return d;
}

/** Extract a vehicle number from scanned QR text (our URL, or a raw number). */
export function vehicleNumberFromQr(text: string): string | null {
  const t = text.trim();
  try {
    const u = new URL(t);
    const m = u.pathname.match(/\/v\/([^/?#]+)/);
    if (m) return normalizeVehicleNumber(decodeURIComponent(m[1]));
    return null;
  } catch {
    const n = normalizeVehicleNumber(t);
    return VEHICLE_NUMBER_RE.test(n) ? n : null;
  }
}

export type VehicleDTO = {
  vehicleNumber: string;
  displayNumber: string;
  vehicleType: VehicleTypeValue;
  customerName: string;
  phone: string;
  model?: string | null;
  notes?: string | null;
  /** When it was first saved (ms). */
  addedAt?: number;
};

const PROVINCE_CODES = ["WP", "CP", "SP", "NP", "EP", "NW", "NC", "UP", "SG"];

/** "WP BAB-1234" -> "BAB-1234": the shop records plates without the province code. */
export function withoutProvince(display: string): string {
  const t = display.trim().toUpperCase();
  const m = t.match(/^([A-Z]{2})[\s-]*([A-Z]{2,3})[\s-]*(\d{4})$/);
  if (m && PROVINCE_CODES.includes(m[1])) return `${m[2]}-${m[3]}`;
  return display.trim();
}
