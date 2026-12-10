import { z } from "zod";
import {
  VEHICLE_NUMBER_RE,
  VEHICLE_TYPES,
  normalizePhone,
  normalizeVehicleNumber,
  tidyDisplayNumber,
  withoutProvince,
} from "./vehicle";

export const vehicleInputSchema = z.object({
  vehicleNumber: z
    .string()
    .trim()
    .min(1, "Enter the vehicle number")
    .max(24, "That number looks too long")
    // The shop records plates without the province code: "WP BAB-1234" -> "BAB-1234".
    .transform((v) => withoutProvince(v))
    .transform((v, ctx) => {
      const normalized = normalizeVehicleNumber(v);
      if (!VEHICLE_NUMBER_RE.test(normalized)) {
        ctx.addIssue({ code: "custom", message: "Use letters and numbers only, e.g. WP BAB-1234" });
        return z.NEVER;
      }
      return { normalized, display: tidyDisplayNumber(v) };
    }),
  customerName: z
    .string()
    .trim()
    .min(2, "Enter the customer's name")
    .max(80, "Keep the name under 80 characters")
    .transform((v) => v.replace(/\s+/g, " ")),
  phone: z
    .string()
    .trim()
    .min(1, "Enter a phone number")
    .transform((v, ctx) => {
      const p = normalizePhone(v);
      if (!p) {
        ctx.addIssue({ code: "custom", message: "Enter a mobile number like 077 123 4567" });
        return z.NEVER;
      }
      return p;
    }),
  vehicleType: z.enum(VEHICLE_TYPES).optional(),
  model: z
    .string()
    .trim()
    .max(40, "Keep the model under 40 characters")
    .transform((v) => v.replace(/\s+/g, " ") || null)
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500, "Keep notes under 500 characters")
    .transform((v) => v || null)
    .optional(),
});

export type VehicleInput = z.input<typeof vehicleInputSchema>;
export type FieldErrors = Partial<Record<keyof VehicleInput, string>>;
