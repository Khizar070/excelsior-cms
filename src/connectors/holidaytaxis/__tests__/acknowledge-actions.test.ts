import { afterEach, describe, expect, it, vi } from "vitest";
import { ACK_TARGET, deallocateAll, describeFailure, sendStatus } from "../actions";
import { describeChanges, payloadStatus } from "../changes";
import { createHtxClient } from "../client";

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

describe("status acknowledgement", () => {
  it("maps each pending status to the only allowed target", () => {
    expect(ACK_TARGET).toEqual({ PCON: "ACON", PAMM: "AAMM", PCAN: "ACAN" });
  });

  it("sends PUT /bookings/{ref} with only the status and the required headers", async () => {
    const { http, calls } = client(() => json(200, { booking: {}, warnings: ["deprecated soon"] }));
    const r = await sendStatus("DEMO-100001", "ACON", http);
    expect(r).toEqual({ ok: true, httpStatus: 200, category: null, errors: null, warnings: ["deprecated soon"] });
    const req = calls[0];
    expect(req.method).toBe("PUT");
    expect(new URL(req.url).pathname).toBe("/bookings/DEMO-100001");
    expect(await req.json()).toEqual({ status: "ACON" });
    expect(req.headers.get("VERSION")).toBe("2026-A");
    expect(req.headers.get("Content-Type")).toBe("application/json");
  });

  it("reports HolidayTaxis error categories without retrying the write", async () => {
    const { http, calls } = client(() => json(400, { errors: { invalidstatus: "Invalid status change" }, warnings: [] }));
    const r = await sendStatus("DEMO-100001", "ACON", http);
    expect(r.ok).toBe(false);
    expect(r.category).toBe("invalidstatus");
    expect(r.errors).toEqual({ invalidstatus: "Invalid status change" });
    expect(calls).toHaveLength(1);
    expect(describeFailure(r, "set ACON")).toMatch(/no longer in that state/);
  });

  it("treats a 5xx as a server error and a thrown fetch as a network failure", async () => {
    const a = client(() => new Response("oops", { status: 503 }));
    expect((await sendStatus("DEMO-100001", "ACON", a.http)).category).toBe("server_error");
    expect(a.calls).toHaveLength(1); // writes are never retried
    const b = client(() => {
      throw new TypeError("fetch failed");
    });
    const r = await sendStatus("DEMO-100001", "ACON", b.http);
    expect(r).toMatchObject({ ok: false, httpStatus: null, category: "network" });
    expect(describeFailure(r, "set ACON")).toMatch(/Could not reach HolidayTaxis/);
  });

  it("de-allocates every vehicle with DELETE /bookings/{ref}/vehicles", async () => {
    const { http, calls } = client(() => new Response(null, { status: 200 }));
    const r = await deallocateAll("DEMO-100003", http);
    expect(r.ok).toBe(true);
    expect(calls[0].method).toBe("DELETE");
    expect(new URL(calls[0].url).pathname).toBe("/bookings/DEMO-100003/vehicles");
    expect(calls[0].headers.get("Content-Type")).toBe("application/json");
    expect(calls[0].body).toBeNull();
  });
});

describe("what changed", () => {
  const before = {
    general: { status: "ACON", passengers: { adults: 1, children: 0, infants: 0 }, datelastmodified: null },
    costs: { currencycode: "GBP", decimalplaces: 2, transfer: 8900 },
    departure: {
      pickup: { pickupdate: "2026-12-07T06:15:00", accommodation: { name: "Hotel A", address1: "1 Road", address3: "W1 1AA" } },
      dropoff: { departuredate: "2026-12-07T09:40:00", flightnumber: "EZY8013" },
      optionalextras: null,
    },
  };
  const after = {
    general: { status: "PAMM", passengers: { adults: 2, children: 0, infants: 0 }, datelastmodified: "2026-12-06T10:00:00" },
    costs: { currencycode: "GBP", decimalplaces: 2, transfer: 9900 },
    departure: {
      pickup: { pickupdate: "2026-12-07T05:45:00", accommodation: { name: "Hotel A", address1: "2 Road", address3: "W1 1AA" } },
      dropoff: { departuredate: "2026-12-07T09:10:00", flightnumber: "EZY8011" },
      optionalextras: [{ extra: "Child Seat", quantity: 1 }],
    },
  };

  it("labels and formats changes, merging address lines and extras into one row each", () => {
    expect(describeChanges(before, after)).toEqual([
      { label: "Adults", before: "1", after: "2" },
      { label: "Transfer price", before: "£89.00", after: "£99.00" },
      { label: "Departure pickup time", before: "Mon 7 Dec, 06:15", after: "Mon 7 Dec, 05:45" },
      { label: "Departure pickup address", before: "1 Road, W1 1AA", after: "2 Road, W1 1AA" },
      { label: "Departure flight departure time", before: "Mon 7 Dec, 09:40", after: "Mon 7 Dec, 09:10" },
      { label: "Departure flight number", before: "EZY8013", after: "EZY8011" },
      { label: "Departure extras", before: "none", after: "1 x Child Seat" },
    ]);
  });

  it("ignores status and system dates, and reads the stored status", () => {
    expect(describeChanges({ general: { status: "ACON" } }, { general: { status: "PAMM" } })).toEqual([]);
    expect(payloadStatus(after)).toBe("PAMM");
    expect(payloadStatus(null)).toBeNull();
  });
});
