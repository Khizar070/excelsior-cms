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

type Codes = Pick<Journey, "pickupGatewayCode" | "dropoffGatewayCode">;

/** Like pickupPlace, but a gateway shows as its code ("LHR") when there is one: for compact routes. */
export function pickupShort(j: Place & Codes): string {
  const atGateway = !j.newPickupLocation && !j.newPickupAddress1 && !j.pickupAccomName && !!j.pickupGatewayName;
  return atGateway && j.pickupGatewayCode ? j.pickupGatewayCode : pickupPlace(j);
}

/** Like dropoffPlace, but a gateway shows as its code when there is one. */
export function dropoffShort(j: Place & Codes): string {
  const atGateway = !j.dropoffAccomName && !!j.dropoffGatewayName;
  return atGateway && j.dropoffGatewayCode ? j.dropoffGatewayCode : dropoffPlace(j);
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

export interface ExtraItem {
  quantity: number;
  /** As received, e.g. "Child Seat (9 - 18kg, 20 - 40lb, 9mths - 4yr)" */
  name: string;
  /** Short lower-case name for summaries: "child seat", "infant seat", "booster seat" or the name as received */
  short: string;
  seat: boolean;
}

function shortExtraName(name: string): string {
  if (/infant|baby/i.test(name) && SEAT_RE.test(name)) return "infant seat";
  if (/booster/i.test(name)) return "booster seat";
  if (SEAT_RE.test(name)) return "child seat";
  return name;
}

/** A journey's optional extras JSON as a list (bad or missing entries skipped). */
export function extrasOf(json: unknown): ExtraItem[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((e) => {
    if (typeof e !== "object" || e === null) return [];
    const name = String((e as { extra?: unknown }).extra ?? "").trim() || "Extra";
    const q = Number((e as { quantity?: unknown }).quantity ?? 1);
    const quantity = Number.isFinite(q) && q > 0 ? Math.floor(q) : 1;
    return [{ quantity, name, short: shortExtraName(name), seat: hasChildSeat([e]) }];
  });
}

/** "1 child seat, 1 infant seat" (same short names added up; seats pluralised). */
export function formatExtras(items: ExtraItem[]): string {
  const totals = new Map<string, { n: number; seat: boolean }>();
  for (const i of items) {
    const t = totals.get(i.short) ?? { n: 0, seat: i.seat };
    t.n += i.quantity;
    totals.set(i.short, t);
  }
  return [...totals.entries()]
    .map(([name, { n, seat }]) => (seat ? `${n} ${name}${n === 1 ? "" : "s"}` : `${n} × ${name}`))
    .join(", ");
}

/** Child, infant and booster seats across journeys, added up. */
export function seatCount(items: ExtraItem[]): number {
  return items.filter((i) => i.seat).reduce((n, i) => n + i.quantity, 0);
}
