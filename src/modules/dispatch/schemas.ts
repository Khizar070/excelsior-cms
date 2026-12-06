// Driver and vehicle forms (docs/08-screens.md section 8). Client-safe: the forms and the server
// validate with the same schemas. Limits follow the columns in prisma/schema.prisma and the
// HolidayTaxis driver-event fields (docs/02-holidaytaxis-api.md 2.10).
import { z } from "zod";
import { toE164 } from "./phone";

export const CONTACT_METHODS = ["VOICE", "SMS", "WHATSAPP", "VIBER"] as const;
export type ContactMethodValue = (typeof CONTACT_METHODS)[number];

export const CONTACT_LABEL: Record<ContactMethodValue, string> = {
  VOICE: "Phone call",
  SMS: "SMS",
  WHATSAPP: "WhatsApp",
  VIBER: "Viber",
};

const trimmed = (max: number, label: string) =>
  z.string().trim().max(max, `${label} can be ${max} characters at most.`);

/** Optional text: empty becomes null. */
const optional = (max: number, label: string) =>
  trimmed(max, label).transform((v) => (v ? v : null));

export const driverFormSchema = z
  .object({
    name: trimmed(191, "Name").min(1, "Enter the driver's name."),
    phone: z.string().trim().min(1, "Enter the driver's mobile number."),
    preferredContact: z.enum(CONTACT_METHODS, "Choose how the driver prefers to be contacted."),
    contactMethods: z.array(z.enum(CONTACT_METHODS)).max(CONTACT_METHODS.length),
    licenseNumber: optional(50, "Licence number"),
    active: z.boolean(),
  })
  .transform((v, ctx) => {
    const phoneE164 = toE164(v.phone);
    if (!phoneE164) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Enter a valid phone number, e.g. 07700 900123 or +33 6 12 34 56 78.",
      });
      return z.NEVER;
    }
    // The preferred method is always one of the contact methods sent to HolidayTaxis.
    const methods = CONTACT_METHODS.filter((m) => m === v.preferredContact || v.contactMethods.includes(m));
    return {
      name: v.name,
      phoneE164,
      preferredContact: v.preferredContact,
      contactMethods: methods,
      licenseNumber: v.licenseNumber,
      active: v.active,
    };
  });

export type DriverFormValues = z.input<typeof driverFormSchema>;
export type DriverData = z.output<typeof driverFormSchema>;

/** "ld24 xke" -> "LD24 XKE" (one space between groups). */
export function normaliseRegistration(v: string): string {
  return v.trim().toUpperCase().replace(/\s+/g, " ");
}

export const vehicleFormSchema = z.object({
  make: optional(100, "Make"),
  model: optional(100, "Model"),
  colour: optional(50, "Colour"),
  registration: trimmed(20, "Registration")
    .min(1, "Enter the registration plate.")
    .transform(normaliseRegistration)
    .refine((v) => /^[A-Z0-9 -]+$/.test(v), "Use letters, numbers, spaces and hyphens only."),
  seats: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,2}$/.test(v) && +v >= 1), "Seats must be a number from 1 to 99.")
    .transform((v) => (v === "" ? null : Number(v))),
  description: optional(255, "Description"),
  active: z.boolean(),
});

export type VehicleFormValues = z.input<typeof vehicleFormSchema>;
export type VehicleData = z.output<typeof vehicleFormSchema>;
