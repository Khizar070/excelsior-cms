// Partner-agnostic booking shapes produced by connectors' mappers and saved by the bookings repo.
import type { Prisma } from "@/generated/prisma/client";

/** Every journey column. Mappers set all of them (null when absent) so updates clear stale values. */
export type NormalizedJourney = Omit<Prisma.JourneyCreateWithoutBookingInput, "id" | "allocations">;

/** Booking columns that come from the partner payload. */
export type NormalizedBookingFields = Omit<
  Prisma.BookingCreateWithoutPartnerInput,
  | "id"
  | "partnerRef"
  | "journeys"
  | "versions"
  | "events"
  | "notes"
  | "allocations"
  | "createdAt"
  | "updatedAt"
  | "syncedAt"
  | "rawJson"
  | "rawHash"
  | "ackStatus"
  | "lastActionUtc"
>;

export interface NormalizedBooking {
  /** Partner booking ref, e.g. HTX-12345678 */
  ref: string;
  fields: NormalizedBookingFields;
  journeys: NormalizedJourney[];
  /** Payload exactly as received, for audit and amendment diffs */
  raw: Prisma.InputJsonValue;
  /** sha256 of the raw payload with keys sorted */
  rawHash: string;
}

export interface NormalizedNote {
  /** UTC */
  noteDateUtc: Date;
  author: string | null;
  text: string;
}

export type SaveOutcome = "created" | "updated" | "unchanged";
