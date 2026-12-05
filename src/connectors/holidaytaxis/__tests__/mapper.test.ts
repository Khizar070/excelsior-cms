import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import {
  emptyToNull,
  hashPayload,
  HtxValidationError,
  indexedToArray,
  mapBookingResponse,
  mapNotesResponse,
  pageFromMoreUrl,
  parseSearchResponse,
} from "../mapper";
import { bookingExample, lastActionSearchExample, notesExample } from "./fixtures";

type Body = { booking: Record<string, any>; warnings: string[] }; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("helpers", () => {
  it("converts booking_N objects to an ordered array and ignores other keys", () => {
    const arr = indexedToArray({ booking_10: "c", booking_2: "b", booking_0: "a", more: "x" }, "booking");
    expect(arr).toEqual(["a", "b", "c"]);
    expect(indexedToArray(undefined, "booking")).toEqual([]);
  });

  it("replaces empty strings with null deeply, leaving other values", () => {
    expect(emptyToNull({ a: "", b: { c: "", d: "x", e: 0 }, f: ["", "y"] })).toEqual({
      a: null,
      b: { c: null, d: "x", e: 0 },
      f: [null, "y"],
    });
  });

  it("hashes independently of key order", () => {
    expect(hashPayload({ a: 1, b: { c: 2, d: 3 } })).toBe(hashPayload({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashPayload({ a: 1 })).not.toBe(hashPayload({ a: 2 }));
  });

  it("reads the page number from a more URL", () => {
    expect(pageFromMoreUrl("https://x/bookings/search/since/2026-01-01T00:00:00/until/2026-01-31T23:59:59/page/2")).toBe(2);
    expect(pageFromMoreUrl(undefined)).toBeNull();
    expect(pageFromMoreUrl("https://x/bookings/search")).toBeNull();
  });
});

describe("parseSearchResponse", () => {
  it("maps the spec example: summaries, empty dates, next page and warnings", () => {
    const page = parseSearchResponse(lastActionSearchExample());
    expect(page.summaries.map((s) => s.ref)).toEqual(["TEST-25733803", "TEST-25732803", "TEST-25729627"]);
    expect(page.summaries[0]).toEqual({
      ref: "TEST-25733803",
      status: "PCON",
      lastActionUtc: new Date("2026-01-15T08:22:29Z"),
    });
    expect(page.invalid).toEqual([]);
    expect(page.nextPage).toBe(2);
    expect(page.warnings).toEqual(["Example Warning"]);
  });

  it("keeps no personal data in summaries", () => {
    const page = parseSearchResponse(lastActionSearchExample());
    expect(Object.keys(page.summaries[0]).sort()).toEqual(["lastActionUtc", "ref", "status"]);
  });

  it("treats 204 (no body) as an empty last page", () => {
    expect(parseSearchResponse(undefined)).toEqual({ summaries: [], invalid: [], nextPage: null, warnings: [] });
  });

  it("reports invalid summaries by index without values", () => {
    const body = lastActionSearchExample() as { bookings: Record<string, Record<string, unknown>> };
    body.bookings.booking_1.status = "BOGUS";
    const page = parseSearchResponse(body);
    expect(page.summaries).toHaveLength(2);
    expect(page.invalid).toEqual([{ index: 1, ref: "TEST-25732803", issues: ["status: invalid_value"] }]);
  });
});

describe("mapBookingResponse", () => {
  it("maps an Arrival with a child seat extra", () => {
    const { booking, warnings } = mapBookingResponse(bookingExample.arrival());
    expect(warnings).toEqual([]);
    expect(booking.ref).toBe("TEST-26767397");
    expect(booking.fields).toMatchObject({
      bookingReference: "J4U78T",
      orderRef: "RHGF-32546",
      status: "PCON",
      bookingType: "Arrival",
      vehicleName: "Private Standard Car 1 - 3",
      unitType: "vehicle",
      unitCount: 1,
      adults: 2,
      children: 1,
      infants: 0,
      language: "en",
      currency: "EUR",
      decimalPlaces: 2,
      costTransfer: 12780,
      costExtras: 1000,
      costCredits: 0,
      dateBookedUtc: new Date("2026-01-01T15:46:40Z"),
      dateModifiedUtc: new Date("2026-02-07T21:18:33Z"),
      dateCancelledUtc: null,
      hasOpenQuery: false,
    });
    expect(booking.journeys).toHaveLength(1);
    const j = booking.journeys[0];
    expect(j).toMatchObject({
      kind: "arrival",
      pickupLocal: "2026-07-03T07:35:00",
      flightTimeLocal: "2026-07-03T07:35:00",
      pickupGatewayType: "Airport",
      pickupGatewayCode: "BCN",
      pickupFlightNumber: "VYY7832",
      originGatewayCode: "LGW",
      dropoffGatewayType: "Resort",
      dropoffGatewayCode: "352",
      dropoffAccomName: "Le Meridien Barcelona",
      dropoffAccomAddress3: "Barcelona",
      destinationGatewayCode: null,
      pickupAccomName: null,
    });
    expect(j.optionalExtrasJson).toEqual([{ extra: "Child Seat (9 - 18kg, 20 - 40lb, 9mths - 4yr)", quantity: 1 }]);
  });

  it("keeps travel times as UK-local wall-clock values, never shifted", () => {
    const { booking } = mapBookingResponse(bookingExample.arrival());
    const j = booking.journeys[0];
    // The Date holds the same wall-clock fields (07:35), not a converted instant.
    expect((j.pickupAt as Date).toISOString()).toBe("2026-07-03T07:35:00.000Z");
  });

  it("maps a Departure: pickup from pickupdate, flight from departuredate, open query, positive credits, null orderref", () => {
    const { booking } = mapBookingResponse(bookingExample.departure());
    expect(booking.fields).toMatchObject({
      bookingType: "Departure",
      orderRef: null,
      hasOpenQuery: true,
      costCredits: 500,
      unitType: "passenger",
      dateModifiedUtc: new Date("2026-03-17T12:35:28Z"),
    });
    expect(booking.journeys).toHaveLength(1);
    expect(booking.journeys[0]).toMatchObject({
      kind: "departure",
      pickupLocal: "2026-08-06T23:40:00",
      flightTimeLocal: "2026-08-07T02:35:00",
      pickupAccomName: "Hotel Copenhagen",
      pickupAccomAddress3: null,
      dropoffGatewayCode: "CPH",
      dropoffFlightNumber: "NSZ3513",
      destinationGatewayCode: "LGW",
    });
    expect(booking.journeys[0].optionalExtrasJson).toBe(Prisma.DbNull);
  });

  it("maps a Return transfer as one booking with arrival and departure journeys, negative credits", () => {
    const { booking } = mapBookingResponse(bookingExample.returnTransfer());
    expect(booking.ref).toBe("TEST-23558153");
    expect(booking.fields.bookingType).toBe("ReturnTransfer");
    expect(booking.fields.costCredits).toBe(-1000);
    expect(booking.journeys.map((j) => j.kind)).toEqual(["arrival", "departure"]);
    expect(booking.journeys[0]).toMatchObject({ pickupGatewayCode: "MEL", pickupFlightNumber: "QFA30" });
    expect(booking.journeys[1]).toMatchObject({ pickupLocal: "2026-08-06T23:40:00", dropoffFlightNumber: "CPA254" });
  });

  it("maps a Tailormade booking: address points, empty line2 becomes null, country and info", () => {
    const { booking } = mapBookingResponse(bookingExample.tailormade());
    expect(booking.fields).toMatchObject({ bookingType: "Tailormade", infants: 1, dateModifiedUtc: null });
    expect(booking.journeys).toHaveLength(1);
    expect(booking.journeys[0]).toMatchObject({
      kind: "tailormade",
      pickupLocal: "2026-08-21T15:00:00",
      flightTimeLocal: null,
      pickupGatewayType: null,
      pickupAddressLine1: "82 Cloudcrest",
      pickupAddressLine2: null,
      pickupAddressCity: "Aliso Viejo",
      pickupAddressPostcode: "CA 92656",
      dropoffAddressCity: "Dana Point",
      countryCode: "US",
      additionalInfo: "Additional notes for tailormade transfer",
    });
  });

  it("sets every journey column so updates clear stale values", () => {
    const columns = Object.values(Prisma.JourneyScalarFieldEnum)
      .filter((c) => c !== "id" && c !== "bookingId")
      .sort();
    for (const example of [bookingExample.returnTransfer(), bookingExample.tailormade()]) {
      for (const j of mapBookingResponse(example).booking.journeys) {
        expect(Object.keys(j).sort()).toEqual(columns);
      }
    }
  });

  it("normalises empty strings: empty orderref and dates become null", () => {
    const body = bookingExample.arrival() as Body;
    body.booking.general.orderref = "";
    body.booking.general.datelastmodified = "";
    body.booking.arrival.pickup.flightnumber = "";
    const { booking } = mapBookingResponse(body);
    expect(booking.fields.orderRef).toBeNull();
    expect(booking.fields.dateModifiedUtc).toBeNull();
    expect(booking.journeys[0].pickupFlightNumber).toBeNull();
  });

  it("accepts dates without seconds", () => {
    const body = bookingExample.arrival() as Body;
    body.booking.arrival.pickup.arrivaldate = "2026-07-03T07:35";
    const { booking } = mapBookingResponse(body);
    expect(booking.journeys[0].pickupLocal).toBe("2026-07-03T07:35:00");
  });

  it("keeps the raw payload untouched and hashes it", () => {
    const body = bookingExample.tailormade() as Body;
    const { booking } = mapBookingResponse(body);
    expect(booking.raw).toEqual(body.booking);
    expect((booking.raw as Body["booking"]).tailormade.pickup.address.line2).toBe("");
    expect(booking.rawHash).toBe(hashPayload(body.booking));
    expect(booking.rawHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects bad data with paths only, never values", () => {
    const body = bookingExample.arrival() as Body;
    body.booking.general.status = "WRONG";
    body.booking.costs.transfer = "12.80";
    let err: unknown;
    try {
      mapBookingResponse(body);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(HtxValidationError);
    const issues = (err as HtxValidationError).issues;
    expect(issues).toContain("general.status: invalid_value");
    expect(issues).toContain("costs.transfer: invalid_type");
    expect(JSON.stringify(issues)).not.toMatch(/Black|02031118877|WRONG|12\.80/);
  });

  it("rejects malformed travel times", () => {
    const body = bookingExample.arrival() as Body;
    body.booking.arrival.pickup.arrivaldate = "03/07/2026 07:35";
    expect(() => mapBookingResponse(body)).toThrow(HtxValidationError);
  });
});

describe("mapNotesResponse", () => {
  it("converts note_N to an ordered array with UTC dates", () => {
    const { notes, invalid, warnings } = mapNotesResponse(notesExample());
    expect(invalid).toBe(0);
    expect(warnings).toEqual(["Example Warning"]);
    expect(notes).toHaveLength(5);
    expect(notes[0]).toEqual({
      noteDateUtc: new Date("2026-05-21T11:46:56Z"),
      author: "John Brown",
      text: "Rate discrepancy query resolved.",
    });
    expect(notes[4].text).toBe("Confirmed Booking");
  });
});
