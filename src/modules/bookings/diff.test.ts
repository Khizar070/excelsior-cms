import { describe, expect, it } from "vitest";
import { diffJson } from "./diff";

describe("diffJson", () => {
  const before = {
    general: { status: "ACON", passengers: { adults: 2, children: 0 } },
    departure: {
      pickup: { pickupdate: "2026-08-06T23:40:00", accommodation: { name: "Hotel A" } },
      optionalextras: null,
    },
    hasopenquery: "",
  };

  it("returns no changes for identical payloads", () => {
    expect(diffJson(before, structuredClone(before))).toEqual([]);
  });

  it("reports changed leaves with dotted paths", () => {
    const after = structuredClone(before);
    after.general.status = "PAMM";
    after.departure.pickup.pickupdate = "2026-08-06T22:40:00";
    expect(diffJson(before, after)).toEqual([
      { path: "general.status", kind: "changed", before: "ACON", after: "PAMM" },
      {
        path: "departure.pickup.pickupdate",
        kind: "changed",
        before: "2026-08-06T23:40:00",
        after: "2026-08-06T22:40:00",
      },
    ]);
  });

  it("reports added array items and ignores null placeholders", () => {
    const after = structuredClone(before) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    after.departure.optionalextras = [{ extra: "Child Seat", quantity: 1 }];
    expect(diffJson(before, after)).toEqual([
      { path: "departure.optionalextras[0].extra", kind: "added", before: null, after: "Child Seat" },
      { path: "departure.optionalextras[0].quantity", kind: "added", before: null, after: 1 },
    ]);
  });

  it("reports removed blocks", () => {
    const after = structuredClone(before) as Record<string, unknown>;
    delete after.departure;
    expect(diffJson(before, after).map((c) => [c.path, c.kind])).toEqual([
      ["departure.pickup.pickupdate", "removed"],
      ["departure.pickup.accommodation.name", "removed"],
    ]);
  });

  it("treats empty string and null as equal by default", () => {
    expect(diffJson({ a: "" }, { a: null })).toEqual([]);
    expect(diffJson({ a: "" }, { a: null }, { emptyAsNull: false })).toHaveLength(1);
  });

  it("skips ignored paths", () => {
    expect(diffJson({ notes: "u1", x: 1 }, { notes: "u2", x: 1 }, { ignore: ["notes"] })).toEqual([]);
  });
});
