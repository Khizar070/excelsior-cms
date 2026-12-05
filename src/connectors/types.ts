// Partner-agnostic connector contract (docs/03-architecture.md).
// Each partner lives in src/connectors/<partner>/ and implements PartnerConnector.
// Nothing here may import from src/app/.

export type BookingStatus = "PCON" | "ACON" | "PAMM" | "AAMM" | "PCAN" | "ACAN";

/** Statuses that need a manual admin acknowledgement. */
export type PendingStatus = "PCON" | "PAMM" | "PCAN";

export type ContactMethod = "VOICE" | "SMS" | "VIBER" | "WHATSAPP";

/** Lightweight result of a search: enough to decide whether to fetch the full booking. */
export interface PartnerBookingSummary {
  ref: string;
  status: BookingStatus;
  /** UTC */
  lastActionAt: Date | null;
}

/**
 * Booking normalised for the bookings module. The field-by-field shape is defined with the mapper
 * (see docs/04-data-model.md); raw payload and hash are always kept for audit and amendment diffs.
 */
export interface NormalizedBooking {
  ref: string;
  status: BookingStatus;
  raw: unknown;
  rawHash: string;
}

export interface Allocation {
  driver: {
    name?: string;
    /** E.164, e.g. +447700900123 */
    phoneNumber: string;
    preferredContactMethod: ContactMethod;
    contactMethods?: ContactMethod[];
    licenseNumber?: string;
  };
  vehicle?: {
    brand?: string;
    model?: string;
    color?: string;
    description?: string;
    registration?: string;
  };
}

export interface ActionResult {
  ok: boolean;
  httpStatus: number;
  /** Partner error categories mapped to messages, e.g. { invalidstatus: "..." } */
  errors: Record<string, string>;
  /** Always stored: partners use them for deprecation notices. */
  warnings: unknown[];
}

export interface PartnerConnector {
  code: string; // "holidaytaxis"
  fetchChangedSince(since: Date): AsyncIterable<PartnerBookingSummary>;
  fetchBooking(ref: string): Promise<NormalizedBooking>;
  acknowledge(ref: string, status: PendingStatus): Promise<ActionResult>;
  sendAllocation(ref: string, vehicleId: string, a: Allocation): Promise<ActionResult>;
  removeAllocation(ref: string, vehicleId?: string): Promise<ActionResult>;
}
