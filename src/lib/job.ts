/** Shared (client + server) types and helpers for service jobs. */

export type JobStatus = "IN_SHOP" | "READY" | "DONE";

export type JobDTO = {
  id: string;
  vehicleNumber: string;
  work: string;
  amount: number | null;
  km: number | null;
  status: JobStatus;
  createdAt: number;
  readyAt: number | null;
  doneAt: number | null;
};

/** An open job with the bike's details, for the "In shop" list on the home screen. */
export type OpenJobDTO = JobDTO & {
  displayNumber: string;
  customerName: string;
  phone: string;
  model: string | null;
};

export type JobInput = { work: string; amount?: string; km?: string };

export const STATUS_LABEL: Record<JobStatus, string> = {
  IN_SHOP: "Working",
  READY: "Ready",
  DONE: "Delivered",
};

export const formatRs = (n: number) => `Rs. ${n.toLocaleString("en-LK")}`;

/** Digits only, e.g. "Rs 2,500" -> 2500. Empty -> null. */
export function parseWhole(v: string | undefined, max: number): number | null | "invalid" {
  const t = (v ?? "").replace(/[^\d]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n <= max ? n : "invalid";
}

/** WhatsApp chat with the "your bike is ready" message typed in. */
export function readyMessageLink(opts: {
  phone: string;
  displayNumber: string;
  customerName: string;
  shopName?: string;
  amount: number | null;
}) {
  const hello = opts.customerName ? `Hello ${opts.customerName.split(" ")[0]},` : "Hello,";
  const lines = [
    `${hello} your bike ${opts.displayNumber} is ready${opts.shopName ? ` at ${opts.shopName}` : ""}.`,
    opts.amount != null ? `Bill: ${formatRs(opts.amount)}` : "",
    "Thank you!",
  ].filter(Boolean);
  return `https://wa.me/${opts.phone.replace(/\D/g, "")}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });

export const timeAgo = (ms: number) => {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
};
