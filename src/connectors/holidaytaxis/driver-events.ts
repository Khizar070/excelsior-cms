// Driver events: PUT / DELETE /bookings/{ref}/vehicles/{vehicleIdentifier} (docs/02-holidaytaxis-api.md 2.10).
// Pure and client-safe: the assign dialog previews exactly the requests the server sends.
//
// - A PUT replaces everything stored for that identifier, so the full record is always sent.
// - `additionalProperties: false`: only the documented fields, and empty values are left out
//   (every string has minLength 1; `vehicle` needs at least one field).
// - One identifier per journey and vehicle: arr-1, dep-1, tai-1 (arr-2 for a second vehicle).
//   A replacement driver or vehicle gets a new identifier after a DELETE of the old one.

import type { HtxPaths } from "./client";

export type DriverEventBody = NonNullable<
  HtxPaths["/bookings/{bookingRef}/vehicles/{vehicleIdentifier}"]["put"]["requestBody"]
>["content"]["application/json"];

export const VEHICLE_ID_RE = /^[A-Za-z0-9._~-]{1,40}$/;

const PREFIX = { arrival: "arr", departure: "dep", tailormade: "tai" } as const;
export type JourneyKindValue = keyof typeof PREFIX;

/**
 * The next free identifier for a journey: "<prefix>-<n>", n one higher than any identifier this
 * booking has used with that prefix (including removed ones, so an identifier is never reused
 * after HolidayTaxis has seen it).
 */
export function nextIdentifier(kind: JourneyKindValue, used: readonly string[]): string {
  const prefix = PREFIX[kind];
  let max = 0;
  for (const id of used) {
    const m = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${max + 1}`;
}

/** Driver and vehicle as stored in the portal (drivers / vehicles tables). */
export interface DriverRecord {
  name: string;
  phoneE164: string;
  preferredContact: string;
  contactMethods: readonly string[];
  licenseNumber: string | null;
}

export interface VehicleRecord {
  make: string | null;
  model: string | null;
  colour: string | null;
  registration: string;
  description: string | null;
}

type ContactMethod = DriverEventBody["driver"]["preferredContactMethod"];
const METHODS: readonly string[] = ["VOICE", "SMS", "VIBER", "WHATSAPP"];
const isMethod = (m: string): m is ContactMethod => METHODS.includes(m);
const text = (v: string | null | undefined) => {
  const t = v?.trim();
  return t ? t.slice(0, 256) : undefined;
};

/** The full PUT body for one driver (and optionally one vehicle). */
export function buildDriverEventBody(driver: DriverRecord, vehicle: VehicleRecord | null): DriverEventBody {
  const preferred = isMethod(driver.preferredContact) ? driver.preferredContact : "VOICE";
  const methods = [...new Set([preferred, ...driver.contactMethods.filter(isMethod)])];
  const body: DriverEventBody = {
    driver: {
      ...(text(driver.name) ? { name: text(driver.name) } : {}),
      phoneNumber: driver.phoneE164,
      preferredContactMethod: preferred,
      contactMethods: methods,
      ...(text(driver.licenseNumber) ? { licenseNumber: text(driver.licenseNumber) } : {}),
    },
  };
  if (vehicle) {
    const v = {
      ...(text(vehicle.make) ? { brand: text(vehicle.make) } : {}),
      ...(text(vehicle.model) ? { model: text(vehicle.model) } : {}),
      ...(text(vehicle.colour) ? { color: text(vehicle.colour) } : {}),
      ...(text(vehicle.description) ? { description: text(vehicle.description) } : {}),
      ...(text(vehicle.registration) ? { registration: text(vehicle.registration) } : {}),
    };
    if (Object.keys(v).length) body.vehicle = v;
  }
  return body;
}

// ───────────────────────── Results ─────────────────────────

/** Reserved-ref outcomes from the spec (TEST-333333 ... TEST-999999), matched anywhere in the response text. */
const KNOWN: { code: string; message: string }[] = [
  { code: "CANCELLED", message: "the booking is cancelled" },
  { code: "BOOKING_TRAVELLED_TOO_LONG_AGO", message: "the booking travelled too long ago" },
  { code: "BOOKING_TRAVELS_TOO_LONG_IN_THE_FUTURE", message: "the booking travels too far in the future; send the driver closer to the day (ideally 48 to 24 hours before pickup)" },
  { code: "INFORMATION_NOT_EXPECTED_FOR_THIS_BOOKING_TYPE", message: "driver details are not expected for this booking type" },
  { code: "ATTEMPT_TO_DE_ALLOCATE_A_VEHICLE_IDENTIFIER_THAT_DOES_NOT_EXIST", message: "HolidayTaxis has no driver stored under this identifier" },
  { code: "BOOKING_DATA_PROVIDED_TOO_EARLY", message: "it was sent too early and may not be shown to the passenger" },
];

export interface DriverEventOutcome {
  ok: boolean;
  httpStatus: number | null;
  category: string | null;
  errors: Record<string, string> | null;
  warnings: string[];
}

/** The reserved-ref code found in the response (error keys, messages or warnings), if any. */
export function knownCode(r: DriverEventOutcome): string | null {
  const haystack = [
    ...Object.keys(r.errors ?? {}),
    ...Object.values(r.errors ?? {}),
    ...r.warnings,
  ]
    .join(" ")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  // Longest codes first so CANCELLED does not shadow a longer match.
  const found = [...KNOWN].sort((a, b) => b.code.length - a.code.length).find((k) => haystack.includes(k.code));
  return found?.code ?? null;
}

/** True when a DELETE failed only because HolidayTaxis never stored that identifier. */
export function isUnknownIdentifier(r: DriverEventOutcome): boolean {
  return r.httpStatus === 400 && knownCode(r) === "ATTEMPT_TO_DE_ALLOCATE_A_VEHICLE_IDENTIFIER_THAT_DOES_NOT_EXIST";
}

/** 202: accepted for processing, but HolidayTaxis may not use it (e.g. sent too early). */
export function isAcceptedLater(r: DriverEventOutcome): boolean {
  return r.ok && r.httpStatus === 202;
}

/** Plain explanation of a 202 or 400 for staff. Never shows raw API output. */
export function describeDriverEvent(r: DriverEventOutcome, action: "send the driver" | "remove the driver"): string {
  const code = knownCode(r);
  const known = code ? KNOWN.find((k) => k.code === code)?.message : null;
  if (r.ok && r.httpStatus === 202) {
    return `HolidayTaxis accepted the details but may not use them${known ? `: ${known}` : ""}. Send again closer to pickup if the passenger needs them.`;
  }
  if (r.ok) return "Sent to HolidayTaxis.";
  switch (r.category) {
    case "network":
      return action === "send the driver"
        ? "No answer from HolidayTaxis, so it may or may not have the driver."
        : "No answer from HolidayTaxis, so the driver may not have been removed. Try again.";
    case "unauthorised":
      return "HolidayTaxis rejected our credentials (API key or server IP). Check the integration settings.";
    case "notfound":
      return `HolidayTaxis does not recognise this booking ref, so it could not ${action}.`;
    case "rate_limited":
      return "HolidayTaxis is limiting requests right now. Wait a minute and try again.";
    case "server_error":
      return `HolidayTaxis had a server error (HTTP ${r.httpStatus}). Try again in a few minutes.`;
  }
  if (known) return `HolidayTaxis refused to ${action}: ${known}.`;
  const detail = r.errors ? Object.values(r.errors).filter(Boolean)[0] : undefined;
  return `HolidayTaxis refused to ${action} (HTTP ${r.httpStatus ?? "no response"})${detail ? `: ${detail}` : "."}`;
}
