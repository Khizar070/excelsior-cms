// Plain-language pieces of a journey for lists and cards (partner-agnostic: uses our columns).
import type { Journey } from "@/generated/prisma/client";

type Place = Pick<
  Journey,
  | "pickupGatewayName" | "pickupAccomName" | "pickupAddressLine1" | "pickupAddressCity" | "newPickupLocation" | "newPickupAddress1"
  | "dropoffGatewayName" | "dropoffAccomName" | "dropoffAddressLine1" | "dropoffAddressCity"
>;

function joinNonEmpty(...parts: (string | null | undefined)[]) {
  return parts.filter(Boolean).join(", ");
}

/** Where the passengers are picked up: new pickup address, accommodation, gateway or street address. */
export function pickupPlace(j: Place): string {
  return (
    j.newPickupLocation ||
    j.newPickupAddress1 ||
    j.pickupAccomName ||
    j.pickupGatewayName ||
    joinNonEmpty(j.pickupAddressLine1, j.pickupAddressCity) ||
    "Pickup not given"
  );
}

export function dropoffPlace(j: Place): string {
  return j.dropoffAccomName || j.dropoffGatewayName || joinNonEmpty(j.dropoffAddressLine1, j.dropoffAddressCity) || "Drop-off not given";
}

type Transport = Pick<
  Journey,
  "kind" | "pickupFlightNumber" | "pickupTrainNumber" | "originGatewayName" | "dropoffFlightNumber" | "dropoffTrainNumber" | "destinationGatewayName"
>;

/** "BA2490 from Madrid Barajas Airport" / "EZY8011 to Geneva Airport", or null. */
export function transportLine(j: Transport): string | null {
  if (j.kind === "arrival") {
    const no = j.pickupFlightNumber || j.pickupTrainNumber;
    if (!no) return null;
    return j.originGatewayName ? `${no} from ${j.originGatewayName}` : no;
  }
  if (j.kind === "departure") {
    const no = j.dropoffFlightNumber || j.dropoffTrainNumber;
    if (!no) return null;
    return j.destinationGatewayName ? `${no} to ${j.destinationGatewayName}` : no;
  }
  return null;
}

/** The flight/train number on its own (for monospace display). */
export function transportNumber(j: Transport): string | null {
  return j.kind === "arrival"
    ? j.pickupFlightNumber || j.pickupTrainNumber
    : j.kind === "departure"
      ? j.dropoffFlightNumber || j.dropoffTrainNumber
      : null;
}

const SEAT_RE = /(child|infant|booster|baby)\s*seat|booster/i;

/** True when the journey's optional extras include a child, infant or booster seat. */
export function hasChildSeat(extras: unknown): boolean {
  if (!Array.isArray(extras)) return false;
  return extras.some((e) => typeof e === "object" && e !== null && SEAT_RE.test(String((e as { extra?: unknown }).extra ?? "")));
}

export const JOURNEY_LABEL: Record<Journey["kind"], string> = {
  arrival: "Arrival",
  departure: "Departure",
  tailormade: "Tailormade",
};

export const BOOKING_TYPE_LABEL: Record<string, string> = {
  Arrival: "Arrival",
  Departure: "Departure",
  ReturnTransfer: "Return transfer",
  Tailormade: "Tailormade",
};
