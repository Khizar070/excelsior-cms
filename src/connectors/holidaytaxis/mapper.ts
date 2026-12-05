// HolidayTaxis payload -> partner-agnostic booking + journeys (docs/02-holidaytaxis-api.md, 04-data-model.md).
//
// - `booking_N` / `note_N` objects become arrays (ordered by N).
// - "" becomes null before validation; the raw payload is kept untouched for audit and diffs.
// - Money stays in integer minor units with decimal places.
// - Travel times stay UK-local strings (plus a sortable wall-clock Date); system dates are UTC.
// - A Return transfer is one booking with an arrival and a departure journey.

import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma, type BookingType } from "@/generated/prisma/client";
import { parseLocal, parseUtc } from "@/lib/time";
import type { NormalizedBooking, NormalizedJourney, NormalizedNote } from "@/modules/bookings/types";

// ───────────────────────── Generic helpers ─────────────────────────

/** Deep copy with every "" replaced by null. */
export function emptyToNull<T>(value: T): T {
  if (value === "") return null as T;
  if (Array.isArray(value)) return value.map(emptyToNull) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, emptyToNull(v)])) as T;
  }
  return value;
}

/** `{ booking_0: a, booking_1: b, more: "..." }` -> `[a, b]`, ordered by index. Other keys are ignored. */
export function indexedToArray<T = unknown>(obj: unknown, prefix: string): T[] {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  const re = new RegExp(`^${prefix}_(\\d+)$`);
  return Object.entries(obj as Record<string, unknown>)
    .map(([k, v]) => [re.exec(k)?.[1], v] as const)
    .filter((e): e is readonly [string, unknown] => e[0] !== undefined)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([, v]) => v as T);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.keys(value as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** sha256 of the payload with keys sorted, so key order never counts as a change. */
export function hashPayload(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

/** Validation failure. `issues` hold paths and codes only, never values (they may be personal data). */
export class HtxValidationError extends Error {
  constructor(
    readonly what: string,
    readonly issues: string[],
  ) {
    super(`${what} failed validation: ${issues.slice(0, 5).join("; ")}`);
    this.name = "HtxValidationError";
  }
}

function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown, what: string): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new HtxValidationError(
    what,
    result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.code}`),
  );
}

// ───────────────────────── Schemas (after "" -> null) ─────────────────────────

const str = z.string().nullish().transform((v) => v ?? null);
const int = z.number().int();

export const BOOKING_STATUSES = ["PCON", "ACON", "PAMM", "AAMM", "PCAN", "ACAN"] as const;
const status = z.enum(BOOKING_STATUSES);
const bookingType = z.enum(["Arrival", "Departure", "Return transfer", "Tailormade"]);

const gateway = z.object({ type: str, name: str, code: str }).nullish();
const accommodation = z
  .object({ name: str, address1: str, address2: str, address3: str, telephone: str })
  .nullish();
const newPickupAddress = z.object({ location: str, address1: str, address2: str, address3: str }).nullish();
const address = z.object({ line1: str, line2: str, city: str, postcode: str }).nullish();
const extras = z.array(z.object({ extra: z.string(), quantity: int })).nullish();
const transport = { flightnumber: str, shipname: str, cruiseline: str, trainnumber: str, busnumber: str };

const arrival = z.object({
  pickup: z.object({
    arrivaldate: str,
    gateway,
    accommodation,
    newpickupaddress: newPickupAddress,
    flightorigingateway: gateway,
    ...transport,
  }),
  dropoff: z.object({ gateway, accommodation, flightdestinationgateway: gateway, ...transport }),
  optionalextras: extras,
});

const departure = z.object({
  pickup: z.object({
    pickupdate: str,
    gateway,
    accommodation,
    newpickupaddress: newPickupAddress,
    flightorigingateway: gateway,
    ...transport,
  }),
  dropoff: z.object({
    departuredate: str,
    gateway,
    accommodation,
    flightdestinationgateway: gateway,
    ...transport,
  }),
  optionalextras: extras,
});

const tailormade = z.object({
  countrycode: str,
  additionalinfo: str,
  pickup: z.object({ transferdate: str, gateway, address }),
  dropoff: z.object({ gateway, address }),
});

const bookingSchema = z.object({
  general: z.object({
    ref: z.string().min(1),
    bookingreference: str,
    orderref: str,
    status,
    bookingtype: bookingType,
    leadpassenger: z.object({ name: str, title: str, firstname: str, lastname: str, telephone: str }).nullish(),
    vehicle: z
      .object({ name: str, unittype: z.enum(["vehicle", "passenger"]).nullish(), unitcount: int.nullish() })
      .nullish(),
    passengers: z.object({ adults: int.nullish(), children: int.nullish(), infants: int.nullish() }).nullish(),
    language: str,
    datebooked: str,
    datelastmodified: str,
    datecancelled: str,
  }),
  costs: z.object({
    currencycode: str,
    decimalplaces: int,
    transfer: int,
    optionalextras: int,
    credits: int,
  }),
  arrival: arrival.nullish(),
  departure: departure.nullish(),
  tailormade: tailormade.nullish(),
  hasopenquery: str,
});

const bookingEnvelope = z.object({ booking: z.unknown(), warnings: z.array(z.string()).nullish() });

const summarySchema = z.object({
  ref: z.string().min(1),
  status,
  bookingtype: bookingType.nullish(),
  lastactiondate: str,
});

const noteSchema = z.object({ notedate: z.string(), user: str, note: z.string() });

// ───────────────────────── Search ─────────────────────────

export interface BookingSummary {
  ref: string;
  status: (typeof BOOKING_STATUSES)[number];
  /** UTC */
  lastActionUtc: Date | null;
}

export interface SearchPage {
  summaries: BookingSummary[];
  /** Summaries that failed validation (index and issues only, no values). */
  invalid: { index: number; ref: string | null; issues: string[] }[];
  /** Next page number from `more`, or null when this is the last page. */
  nextPage: number | null;
  warnings: string[];
}

/** Page number from a `more` URL such as ".../until/2026-01-31T23:59:59/page/2". */
export function pageFromMoreUrl(more: unknown): number | null {
  if (typeof more !== "string" || !more) return null;
  const m = /\/page\/(\d+)\/?(?:[?#].*)?$/.exec(more);
  return m ? Number(m[1]) : null;
}

/** Parse a last-action search response. `body` is undefined for 204 No Content. */
export function parseSearchResponse(body: unknown): SearchPage {
  const page: SearchPage = { summaries: [], invalid: [], nextPage: null, warnings: [] };
  if (!body || typeof body !== "object") return page;
  const b = body as { bookings?: unknown; more?: unknown; warnings?: unknown };

  page.warnings = Array.isArray(b.warnings) ? b.warnings.filter((w): w is string => typeof w === "string") : [];
  // JSON puts `more` inside `bookings`; the XML example has it at the top level. Accept both.
  const more = (b.bookings as { more?: unknown } | undefined)?.more ?? b.more;
  page.nextPage = pageFromMoreUrl(more);
  if (more && page.nextPage === null) page.warnings.push("Could not read the next page number from `more`");

  indexedToArray(b.bookings, "booking").forEach((raw, index) => {
    const result = summarySchema.safeParse(emptyToNull(raw));
    if (!result.success) {
      const ref = (raw as { ref?: unknown })?.ref;
      page.invalid.push({
        index,
        ref: typeof ref === "string" ? ref : null,
        issues: result.error.issues.map((i) => `${i.path.join(".")}: ${i.code}`),
      });
      return;
    }
    const s = result.data;
    let lastActionUtc: Date | null = null;
    try {
      lastActionUtc = parseUtc(s.lastactiondate);
    } catch {
      page.invalid.push({ index, ref: s.ref, issues: ["lastactiondate: invalid_format"] });
      return;
    }
    page.summaries.push({ ref: s.ref, status: s.status, lastActionUtc });
  });
  return page;
}

// ───────────────────────── Booking ─────────────────────────

const BOOKING_TYPE: Record<z.infer<typeof bookingType>, BookingType> = {
  Arrival: "Arrival",
  Departure: "Departure",
  "Return transfer": "ReturnTransfer",
  Tailormade: "Tailormade",
};

type Gateway = z.infer<typeof gateway>;
type Accommodation = z.infer<typeof accommodation>;
type Address = z.infer<typeof address>;
type Transport = { [K in keyof typeof transport]: string | null };

function local(value: string | null, field: string) {
  try {
    return parseLocal(value);
  } catch {
    throw new HtxValidationError("booking", [`${field}: invalid_format`]);
  }
}

function utc(value: string | null, field: string) {
  try {
    return parseUtc(value);
  } catch {
    throw new HtxValidationError("booking", [`${field}: invalid_format`]);
  }
}

function point(side: "pickup" | "dropoff", g: Gateway, acc: Accommodation, addr: Address, t: Transport | null) {
  const p = side;
  return {
    [`${p}GatewayType`]: g?.type ?? null,
    [`${p}GatewayName`]: g?.name ?? null,
    [`${p}GatewayCode`]: g?.code ?? null,
    [`${p}AccomName`]: acc?.name ?? null,
    [`${p}AccomAddress1`]: acc?.address1 ?? null,
    [`${p}AccomAddress2`]: acc?.address2 ?? null,
    [`${p}AccomAddress3`]: acc?.address3 ?? null,
    [`${p}AccomTelephone`]: acc?.telephone ?? null,
    [`${p}AddressLine1`]: addr?.line1 ?? null,
    [`${p}AddressLine2`]: addr?.line2 ?? null,
    [`${p}AddressCity`]: addr?.city ?? null,
    [`${p}AddressPostcode`]: addr?.postcode ?? null,
    [`${p}FlightNumber`]: t?.flightnumber ?? null,
    [`${p}ShipName`]: t?.shipname ?? null,
    [`${p}CruiseLine`]: t?.cruiseline ?? null,
    [`${p}TrainNumber`]: t?.trainnumber ?? null,
    [`${p}BusNumber`]: t?.busnumber ?? null,
  };
}

interface JourneyParts {
  kind: NormalizedJourney["kind"];
  pickupTime: string | null;
  pickupField: string;
  flightTime: string | null;
  flightField: string;
  pickup: [Gateway, Accommodation, Address, Transport | null];
  dropoff: [Gateway, Accommodation, Address, Transport | null];
  origin: Gateway;
  destination: Gateway;
  newPickup: z.infer<typeof newPickupAddress>;
  countryCode: string | null;
  additionalInfo: string | null;
  extras: z.infer<typeof extras>;
}

function journey(j: JourneyParts): NormalizedJourney {
  const pickupAt = local(j.pickupTime, j.pickupField);
  const flight = local(j.flightTime, j.flightField);
  return {
    kind: j.kind,
    pickupLocal: pickupAt?.text ?? null,
    pickupAt: pickupAt?.date ?? null,
    flightTimeLocal: flight?.text ?? null,
    ...(point("pickup", ...j.pickup) as Record<string, string | null>),
    ...(point("dropoff", ...j.dropoff) as Record<string, string | null>),
    originGatewayType: j.origin?.type ?? null,
    originGatewayName: j.origin?.name ?? null,
    originGatewayCode: j.origin?.code ?? null,
    destinationGatewayType: j.destination?.type ?? null,
    destinationGatewayName: j.destination?.name ?? null,
    destinationGatewayCode: j.destination?.code ?? null,
    newPickupLocation: j.newPickup?.location ?? null,
    newPickupAddress1: j.newPickup?.address1 ?? null,
    newPickupAddress2: j.newPickup?.address2 ?? null,
    newPickupAddress3: j.newPickup?.address3 ?? null,
    countryCode: j.countryCode,
    additionalInfo: j.additionalInfo,
    optionalExtrasJson: j.extras && j.extras.length ? j.extras : Prisma.DbNull,
  } as NormalizedJourney;
}

/**
 * Map a RetrieveIndividualBooking / UpdateIndividualBooking response body.
 * Throws HtxValidationError when required fields are missing or malformed.
 */
export function mapBookingResponse(body: unknown): { booking: NormalizedBooking; warnings: string[] } {
  const envelope = parseOrThrow(bookingEnvelope, body, "booking response");
  const raw = envelope.booking;
  const b = parseOrThrow(bookingSchema, emptyToNull(raw), "booking");
  const g = b.general;

  const journeys: NormalizedJourney[] = [];
  if (b.arrival) {
    const a = b.arrival;
    journeys.push(
      journey({
        kind: "arrival",
        pickupTime: a.pickup.arrivaldate,
        pickupField: "arrival.pickup.arrivaldate",
        flightTime: a.pickup.arrivaldate,
        flightField: "arrival.pickup.arrivaldate",
        pickup: [a.pickup.gateway, a.pickup.accommodation, null, a.pickup],
        dropoff: [a.dropoff.gateway, a.dropoff.accommodation, null, a.dropoff],
        origin: a.pickup.flightorigingateway,
        destination: a.dropoff.flightdestinationgateway,
        newPickup: a.pickup.newpickupaddress,
        countryCode: null,
        additionalInfo: null,
        extras: a.optionalextras,
      }),
    );
  }
  if (b.departure) {
    const d = b.departure;
    journeys.push(
      journey({
        kind: "departure",
        pickupTime: d.pickup.pickupdate,
        pickupField: "departure.pickup.pickupdate",
        flightTime: d.dropoff.departuredate,
        flightField: "departure.dropoff.departuredate",
        pickup: [d.pickup.gateway, d.pickup.accommodation, null, d.pickup],
        dropoff: [d.dropoff.gateway, d.dropoff.accommodation, null, d.dropoff],
        origin: d.pickup.flightorigingateway,
        destination: d.dropoff.flightdestinationgateway,
        newPickup: d.pickup.newpickupaddress,
        countryCode: null,
        additionalInfo: null,
        extras: d.optionalextras,
      }),
    );
  }
  if (b.tailormade) {
    const t = b.tailormade;
    journeys.push(
      journey({
        kind: "tailormade",
        pickupTime: t.pickup.transferdate,
        pickupField: "tailormade.pickup.transferdate",
        flightTime: null,
        flightField: "",
        pickup: [t.pickup.gateway, null, t.pickup.address, null],
        dropoff: [t.dropoff.gateway, null, t.dropoff.address, null],
        origin: null,
        destination: null,
        newPickup: null,
        countryCode: t.countrycode,
        additionalInfo: t.additionalinfo,
        extras: null,
      }),
    );
  }

  const booking: NormalizedBooking = {
    ref: g.ref,
    fields: {
      bookingReference: g.bookingreference,
      orderRef: g.orderref,
      status: g.status,
      bookingType: BOOKING_TYPE[g.bookingtype],
      vehicleName: g.vehicle?.name ?? null,
      unitType: g.vehicle?.unittype ?? null,
      unitCount: g.vehicle?.unitcount ?? null,
      adults: g.passengers?.adults ?? 0,
      children: g.passengers?.children ?? 0,
      infants: g.passengers?.infants ?? 0,
      language: g.language ? g.language.slice(0, 2).toLowerCase() : null,
      leadTitle: g.leadpassenger?.title ?? null,
      leadFirst: g.leadpassenger?.firstname ?? null,
      leadLast: g.leadpassenger?.lastname ?? null,
      leadName: g.leadpassenger?.name ?? null,
      leadPhone: g.leadpassenger?.telephone ?? null,
      currency: b.costs.currencycode,
      decimalPlaces: b.costs.decimalplaces,
      costTransfer: b.costs.transfer,
      costExtras: b.costs.optionalextras,
      costCredits: b.costs.credits,
      dateBookedUtc: utc(g.datebooked, "general.datebooked"),
      dateModifiedUtc: utc(g.datelastmodified, "general.datelastmodified"),
      dateCancelledUtc: utc(g.datecancelled, "general.datecancelled"),
      hasOpenQuery: b.hasopenquery === "Y",
    },
    journeys,
    raw: raw as Prisma.InputJsonValue,
    rawHash: hashPayload(raw),
  };

  return { booking, warnings: envelope.warnings ?? [] };
}

// ───────────────────────── Notes ─────────────────────────

/** Map a RetrieveBookingNotes response: `note_N` objects to an ordered array. */
export function mapNotesResponse(body: unknown): { notes: NormalizedNote[]; invalid: number; warnings: string[] } {
  const b = (body ?? {}) as { notes?: unknown; warnings?: unknown };
  const notes: NormalizedNote[] = [];
  let invalid = 0;
  for (const raw of indexedToArray(b.notes, "note")) {
    const r = noteSchema.safeParse(emptyToNull(raw));
    let date: Date | null = null;
    if (r.success) {
      try {
        date = parseUtc(r.data.notedate);
      } catch {
        date = null;
      }
    }
    if (!r.success || !date) {
      invalid++;
      continue;
    }
    notes.push({ noteDateUtc: date, author: r.data.user, text: r.data.note });
  }
  const warnings = Array.isArray(b.warnings) ? b.warnings.filter((w): w is string => typeof w === "string") : [];
  return { notes, invalid, warnings };
}
