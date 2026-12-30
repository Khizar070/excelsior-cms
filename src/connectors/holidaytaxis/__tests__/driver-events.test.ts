import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteDriverEvent, putDriverEvent } from "../actions";
import { planAssignment, vehicleSlots, type CurrentAllocation } from "../assign-plan";
import { createHtxClient } from "../client";
import {
  buildDriverEventBody,
  describeDriverEvent,
  isUnknownIdentifier,
  knownCode,
  nextIdentifier,
  VEHICLE_ID_RE,
  type DriverEventOutcome,
} from "../driver-events";

function client(respond: (req: Request) => Response | Promise<Response>) {
  const calls: Request[] = [];
  vi.stubGlobal("fetch", async (req: Request) => {
    calls.push(req);
    return respond(req);
  });
  return { http: createHtxClient({ baseUrl: "http://htx.test", apiKey: "k", logCall: () => {} }), calls };
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

const driver = {
  name: "Daniel Okafor",
  phoneE164: "+447700900101",
  preferredContact: "WHATSAPP",
  contactMethods: ["VOICE", "SMS"],
  licenseNumber: "OKAFO801015D99AB",
};
const vehicle = { make: "Mercedes-Benz", model: "E-Class", colour: "Black", registration: "LD24 XKE", description: "Executive saloon" };

describe("driver event body", () => {
  it("sends the full record with only documented fields", () => {
    expect(buildDriverEventBody(driver, vehicle)).toEqual({
      driver: {
        name: "Daniel Okafor",
        phoneNumber: "+447700900101",
        preferredContactMethod: "WHATSAPP",
        contactMethods: ["WHATSAPP", "VOICE", "SMS"],
        licenseNumber: "OKAFO801015D99AB",
      },
      vehicle: { brand: "Mercedes-Benz", model: "E-Class", color: "Black", description: "Executive saloon", registration: "LD24 XKE" },
    });
  });

  it("leaves out empty fields (minLength 1) and the vehicle when there is none", () => {
    const body = buildDriverEventBody({ ...driver, name: " ", licenseNumber: null }, null);
    expect(body).toEqual({
      driver: { phoneNumber: "+447700900101", preferredContactMethod: "WHATSAPP", contactMethods: ["WHATSAPP", "VOICE", "SMS"] },
    });
    const partial = buildDriverEventBody(driver, { make: null, model: "", colour: null, registration: "AB12 CDE", description: null });
    expect(partial.vehicle).toEqual({ registration: "AB12 CDE" });
  });
});

describe("vehicle identifiers", () => {
  it("uses arr-/dep-/tai- per journey and never reuses a number", () => {
    expect(nextIdentifier("arrival", [])).toBe("arr-1");
    expect(nextIdentifier("departure", ["arr-1"])).toBe("dep-1");
    expect(nextIdentifier("arrival", ["arr-1", "arr-3", "dep-7"])).toBe("arr-4");
    expect(nextIdentifier("tailormade", ["tai-9"])).toBe("tai-10");
  });

  it("produces identifiers that match the spec pattern", () => {
    expect(VEHICLE_ID_RE.test(nextIdentifier("departure", ["dep-41"]))).toBe(true);
    expect(VEHICLE_ID_RE.test("has space")).toBe(false);
    expect(VEHICLE_ID_RE.test("x".repeat(41))).toBe(false);
  });

  it("gives one row per vehicle for multi-vehicle bookings", () => {
    expect(vehicleSlots("vehicle", 3, 0)).toBe(3);
    expect(vehicleSlots("vehicle", 13, 0)).toBe(13);
    expect(vehicleSlots("passenger", 4, 0)).toBe(1);
    expect(vehicleSlots("vehicle", 1, 2)).toBe(2);
    expect(vehicleSlots(null, null, 0)).toBe(1);
  });
});

describe("assignment plan", () => {
  const sent: CurrentAllocation = { id: "a1", vehicleIdentifier: "arr-1", driverId: "d1", vehicleId: "v1", sent: true, confirmed: true };
  const draft: CurrentAllocation = { ...sent, sent: false, confirmed: false };
  const plan = (current: CurrentAllocation[], rows: { allocationId: string | null; driverId: string | null; vehicleId: string | null }[], send: boolean) =>
    planAssignment({ kind: "arrival", current, rows, usedIdentifiers: current.map((c) => c.vehicleIdentifier), send });

  it("new driver: one PUT with a new identifier", () => {
    const p = plan([], [{ allocationId: null, driverId: "d1", vehicleId: "v1" }], true);
    expect(p.problems).toEqual([]);
    expect(p.steps).toEqual([{ op: "put", allocationId: null, vehicleIdentifier: "arr-1", driverId: "d1", vehicleId: "v1", remote: true, row: 0 }]);
  });

  it("changing a sent driver: DELETE the old identifier first, then PUT a new one", () => {
    const p = plan([sent], [{ allocationId: "a1", driverId: "d2", vehicleId: "v1" }], true);
    expect(p.steps.map((s) => `${s.op} ${s.vehicleIdentifier} ${s.remote}`)).toEqual(["delete arr-1 true", "put arr-2 true"]);
  });

  it("a change to a driver HolidayTaxis holds cannot be saved without sending", () => {
    const p = plan([sent], [{ allocationId: "a1", driverId: "d2", vehicleId: "v1" }], false);
    expect(p.problems[0]).toMatch(/must be sent/);
  });

  it("a draft that was never sent is replaced locally and keeps its identifier", () => {
    const p = plan([draft], [{ allocationId: "a1", driverId: "d2", vehicleId: null }], false);
    expect(p.problems).toEqual([]);
    expect(p.steps.map((s) => `${s.op} ${s.vehicleIdentifier} ${s.remote}`)).toEqual(["delete arr-1 false", "put arr-1 false"]);
  });

  it("unchanged and confirmed: nothing to do; unchanged draft is sent with the same identifier", () => {
    expect(plan([sent], [{ allocationId: "a1", driverId: "d1", vehicleId: "v1" }], true).empty).toBe(true);
    const p = plan([draft], [{ allocationId: "a1", driverId: "d1", vehicleId: "v1" }], true);
    expect(p.steps).toEqual([{ op: "put", allocationId: "a1", vehicleIdentifier: "arr-1", driverId: "d1", vehicleId: "v1", remote: true, row: 0 }]);
  });

  it("removal sends DELETE only when HolidayTaxis holds it", () => {
    expect(plan([sent], [{ allocationId: "a1", driverId: null, vehicleId: null }], true).steps).toEqual([
      { op: "delete", allocationId: "a1", vehicleIdentifier: "arr-1", remote: true, row: 0 },
    ]);
    expect(plan([draft], [{ allocationId: "a1", driverId: null, vehicleId: null }], false).steps[0]).toMatchObject({ remote: false });
  });

  it("rejects a vehicle without a driver, duplicates and stale rows", () => {
    expect(plan([], [{ allocationId: null, driverId: null, vehicleId: "v1" }], true).problems[0]).toMatch(/Choose a driver/);
    expect(
      plan([], [
        { allocationId: null, driverId: "d1", vehicleId: "v1" },
        { allocationId: null, driverId: "d1", vehicleId: "v2" },
      ], true).problems,
    ).toContain("The same driver is chosen twice.");
    expect(plan([sent], [{ allocationId: null, driverId: "d1", vehicleId: null }], true).problems[0]).toMatch(/changed since/);
  });

  it.each([
    ["arrival", "arr"],
    ["departure", "dep"],
  ] as const)("numbers 13 vehicles on the %s as %s-1 to %s-13", (kind, prefix) => {
    const rows = Array.from({ length: 13 }, (_, i) => ({ allocationId: null, driverId: `d${i}`, vehicleId: `v${i}` }));
    const p = planAssignment({ kind, current: [], rows, usedIdentifiers: [], send: true });
    expect(p.problems).toEqual([]);
    expect(p.steps.map((s) => `${s.op} ${s.vehicleIdentifier}`)).toEqual(rows.map((_, i) => `put ${prefix}-${i + 1}`));
  });

  it("puts every DELETE before any PUT in multi-vehicle changes", () => {
    const second: CurrentAllocation = { ...sent, id: "a2", vehicleIdentifier: "arr-2", driverId: "d2", vehicleId: "v2" };
    const p = plan(
      [sent, second],
      [
        { allocationId: "a1", driverId: "d3", vehicleId: "v1" },
        { allocationId: "a2", driverId: "d4", vehicleId: "v2" },
      ],
      true,
    );
    expect(p.steps.map((s) => `${s.op} ${s.vehicleIdentifier}`)).toEqual(["delete arr-1", "delete arr-2", "put arr-3", "put arr-4"]);
  });
});

describe("driver event calls", () => {
  it("PUTs /bookings/{ref}/vehicles/{id} with the body and the required headers", async () => {
    const { http, calls } = client(() => json(200, { status: "OK", warnings: [] }));
    const body = buildDriverEventBody(driver, vehicle);
    const r = await putDriverEvent("TEST-111111", "arr-1", body, http);
    expect(r).toMatchObject({ ok: true, httpStatus: 200 });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("PUT");
    expect(new URL(calls[0].url).pathname).toBe("/bookings/TEST-111111/vehicles/arr-1");
    expect(calls[0].headers.get("API_KEY")).toBe("k");
    expect(calls[0].headers.get("VERSION")).toBe("2026-A");
    expect(calls[0].headers.get("Accept")).toBe("application/json");
    expect(calls[0].headers.get("Content-Type")).toBe("application/json");
    expect(await calls[0].json()).toEqual(body);
  });

  it("DELETE sends the required headers and Content-Type, with no body", async () => {
    const { http, calls } = client(() => json(200, { status: "OK", warnings: [] }));
    const r = await deleteDriverEvent("TEST-111111", "arr-1", http);
    expect(r).toMatchObject({ ok: true, httpStatus: 200 });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toBe("http://htx.test/bookings/TEST-111111/vehicles/arr-1");
    // Exact set: staging answers 415 when Content-Type is missing.
    expect(Object.fromEntries(calls[0].headers)).toEqual({
      accept: "application/json",
      api_key: "k",
      "content-type": "application/json",
      version: "2026-A",
    });
    expect(calls[0].body).toBeNull();
  });

  it("DELETEs one identifier and is never retried", async () => {
    const { http, calls } = client(() => new Response("busy", { status: 503 }));
    const r = await deleteDriverEvent("TEST-111111", "dep-1", http);
    expect(r).toMatchObject({ ok: false, category: "server_error" });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("DELETE");
    expect(new URL(calls[0].url).pathname).toBe("/bookings/TEST-111111/vehicles/dep-1");
  });
});

describe("driver event results (reserved TEST refs)", () => {
  const r = (httpStatus: number, errors: Record<string, string> | null, warnings: string[] = []): DriverEventOutcome => ({
    ok: httpStatus < 300,
    httpStatus,
    category: httpStatus < 300 ? null : errors ? Object.keys(errors)[0] : `http_${httpStatus}`,
    errors,
    warnings,
  });

  it("explains a 202 as accepted but maybe not used", () => {
    const res = r(202, null, ["BOOKING_DATA_PROVIDED_TOO_EARLY"]);
    expect(describeDriverEvent(res, "send the driver")).toMatch(/may not use them: it was sent too early/);
  });

  it("explains each documented 400", () => {
    expect(describeDriverEvent(r(400, { error: "CANCELLED" }), "send the driver")).toMatch(/booking is cancelled/);
    expect(describeDriverEvent(r(400, { error: "BOOKING_TRAVELLED_TOO_LONG_AGO" }), "send the driver")).toMatch(/travelled too long ago/);
    expect(describeDriverEvent(r(400, { error: "Booking travels too long in the future" }), "send the driver")).toMatch(/too far in the future/);
    expect(describeDriverEvent(r(400, { error: "INFORMATION_NOT_EXPECTED_FOR_THIS_BOOKING_TYPE" }), "send the driver")).toMatch(/not expected for this booking type/);
    const unknown = r(400, { error: "ATTEMPT_TO_DE_ALLOCATE_A_VEHICLE_IDENTIFIER_THAT_DOES_NOT_EXIST" });
    expect(isUnknownIdentifier(unknown)).toBe(true);
    expect(knownCode(r(400, { CANCELLED: "x" }))).toBe("CANCELLED");
  });

  it("falls back to the HTTP status and first message for anything else", () => {
    expect(describeDriverEvent(r(404, { notfound: "No booking" }), "send the driver")).toMatch(/does not recognise this booking ref/);
    expect(describeDriverEvent(r(400, { error: "Something odd" }), "remove the driver")).toBe("HolidayTaxis refused to remove the driver (HTTP 400): Something odd");
  });
});
