// assignJourney orchestration with an in-memory database, lock and HolidayTaxis stub.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Alloc = {
  id: string;
  bookingId: string;
  journeyId: string;
  vehicleIdentifier: string;
  driverId: string | null;
  vehicleId: string | null;
  sentAt: Date | null;
  httpStatus: number | null;
  responseJson: unknown;
  deallocatedAt: Date | null;
  createdAt: Date;
};

const state = vi.hoisted(() => ({
  bookingStatus: "ACON",
  allocations: [] as Alloc[],
  events: [] as { type: string; payload: unknown; result: unknown }[],
  drivers: [] as Record<string, unknown>[],
  vehicles: [] as Record<string, unknown>[],
  lockFree: true,
  released: 0,
  seq: 0,
}));

vi.mock("@/lib/db", () => {
  const T0 = new Date("2026-12-01T00:00:00Z");
  const withRefs = (a: Alloc) => ({
    ...a,
    driver: a.driverId ? { updatedAt: T0 } : null,
    vehicle: a.vehicleId ? { updatedAt: T0 } : null,
  });
  const db = {
    journey: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === "j1" ? { id: "j1", kind: "arrival", bookingId: "b1", booking: { id: "b1", partnerRef: "TEST-111111", status: state.bookingStatus } } : null,
    },
    allocation: {
      findMany: async ({ where }: { where: { journeyId?: string; bookingId?: string; deallocatedAt?: null } }) => {
        if (where.journeyId) return state.allocations.filter((a) => a.journeyId === where.journeyId && !a.deallocatedAt).map(withRefs);
        return state.allocations.filter((a) => a.bookingId === where.bookingId);
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const a = state.allocations.find((x) => x.id === where.id);
        if (!a) throw new Error("not found");
        return a;
      },
      create: async ({ data }: { data: Partial<Alloc> }) => {
        const a: Alloc = {
          id: `new-${++state.seq}`,
          bookingId: data.bookingId!,
          journeyId: data.journeyId!,
          vehicleIdentifier: data.vehicleIdentifier!,
          driverId: data.driverId ?? null,
          vehicleId: data.vehicleId ?? null,
          sentAt: null,
          httpStatus: null,
          responseJson: null,
          deallocatedAt: null,
          createdAt: new Date(),
        };
        state.allocations.push(a);
        return a;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Alloc> }) => {
        const a = state.allocations.find((x) => x.id === where.id)!;
        Object.assign(a, data);
        return a;
      },
    },
    bookingEvent: {
      create: async ({ data }: { data: { type: string; payload: unknown; result: unknown } }) => {
        state.events.push({ type: data.type, payload: data.payload, result: data.result });
        return data;
      },
    },
    driver: { findMany: async ({ where }: { where: { id: { in: string[] } } }) => state.drivers.filter((d) => where.id.in.includes(d.id as string)) },
    vehicle: { findMany: async ({ where }: { where: { id: { in: string[] } } }) => state.vehicles.filter((v) => where.id.in.includes(v.id as string)) },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  };
  return { db };
});

vi.mock("@/lib/job-lock", () => ({
  acquireLock: async () =>
    state.lockFree
      ? {
          key: "assign:b1",
          token: "t",
          refresh: async () => {},
          release: async () => {
            state.released++;
          },
        }
      : null,
}));

import { assignJourney } from "../allocate";
import { createHtxClient } from "../client";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function client(respond: (req: Request) => Response | Promise<Response>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (req: Request) => {
    calls.push(`${req.method} ${new URL(req.url).pathname}`);
    return respond(req);
  });
  return { http: createHtxClient({ baseUrl: "http://htx.test", apiKey: "k", logCall: () => {} }), calls };
}

function alloc(p: Partial<Alloc> & { id: string; vehicleIdentifier: string }): Alloc {
  return {
    bookingId: "b1",
    journeyId: "j1",
    driverId: "d1",
    vehicleId: "v1",
    sentAt: new Date("2026-12-02T00:00:00Z"),
    httpStatus: 200,
    responseJson: null,
    deallocatedAt: null,
    createdAt: new Date("2026-12-02T00:00:00Z"),
    ...p,
  };
}

const base = { bookingId: "b1", journeyId: "j1", userId: "u1" };
const active = (id: string) => state.allocations.filter((a) => a.journeyId === "j1" && !a.deallocatedAt && a.id === id)[0];

beforeEach(() => {
  state.bookingStatus = "ACON";
  state.allocations = [];
  state.events = [];
  state.lockFree = true;
  state.released = 0;
  state.seq = 0;
  state.drivers = ["d1", "d2", "d3"].map((id) => ({
    id,
    name: `Driver ${id}`,
    phoneE164: "+447700900101",
    preferredContact: "VOICE",
    contactMethods: ["VOICE"],
    licenseNumber: null,
    active: id !== "d3",
  }));
  state.vehicles = [{ id: "v1", make: "Toyota", model: "Prius", colour: "Blue", registration: "AB12 CDE", description: null, active: true }];
});
afterEach(() => vi.unstubAllGlobals());

describe("assignJourney", () => {
  it("a failed DELETE stops the change: no PUT, the current driver stays", async () => {
    state.allocations = [alloc({ id: "a1", vehicleIdentifier: "arr-1" })];
    const { http, calls } = client(() => json(400, { errors: { error: "Something went wrong" }, warnings: [] }));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: "a1", driverId: "d2", vehicleId: "v1" }] }, http);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/No new driver was sent; the current one stays assigned/);
    expect(calls).toEqual(["DELETE /bookings/TEST-111111/vehicles/arr-1"]);
    expect(active("a1")?.driverId).toBe("d1");
    expect(state.allocations).toHaveLength(1);
    expect(state.released).toBe(1);
  });

  it.each([
    ["removal", null, []],
    ["driver change", "d2", ["PUT /bookings/TEST-111111/vehicles/arr-2"]],
  ])("a %s refused with 415 can be retried", async (_name, driverId, puts) => {
    state.allocations = [alloc({ id: "a1", vehicleIdentifier: "arr-1" })];
    let refuse = true;
    const { http, calls } = client(() =>
      refuse ? json(415, { errors: { UnsupportedMediaType: "Unsupported" }, warnings: [] }) : json(200, { status: "OK", warnings: [] }),
    );
    const input = { ...base, send: true, rows: [{ allocationId: "a1", driverId, vehicleId: driverId ? "v1" : null }] };
    const del = "DELETE /bookings/TEST-111111/vehicles/arr-1";

    expect((await assignJourney(input, http)).ok).toBe(false);
    expect(calls).toEqual([del]);
    expect(active("a1")).toMatchObject({ driverId: "d1", httpStatus: 200 });
    expect(state.events[0].result).toMatchObject({ httpStatus: 415, category: "UnsupportedMediaType" });

    refuse = false;
    expect((await assignJourney(input, http)).ok).toBe(true);
    expect(calls).toEqual([del, del, ...puts]);
    expect(active("a1")).toBeUndefined();
    expect(state.released).toBe(2);
  });

  it("an unknown identifier on DELETE counts as removed and the PUT follows", async () => {
    state.allocations = [alloc({ id: "a1", vehicleIdentifier: "arr-1" })];
    const { http, calls } = client((req) =>
      req.method === "DELETE"
        ? json(400, { errors: { error: "ATTEMPT_TO_DE_ALLOCATE_A_VEHICLE_IDENTIFIER_THAT_DOES_NOT_EXIST" }, warnings: [] })
        : json(200, { status: "OK", warnings: [] }),
    );
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: "a1", driverId: "d2", vehicleId: "v1" }] }, http);
    expect(r.ok).toBe(true);
    expect(calls).toEqual(["DELETE /bookings/TEST-111111/vehicles/arr-1", "PUT /bookings/TEST-111111/vehicles/arr-2"]);
    expect(state.allocations.find((a) => a.id === "a1")!.deallocatedAt).not.toBeNull();
    expect(state.allocations.find((a) => a.vehicleIdentifier === "arr-2")).toMatchObject({ driverId: "d2", httpStatus: 200 });
  });

  it("a 202 marks the allocation as sent and returns a warning", async () => {
    const { http } = client(() => json(202, { status: "OK", warnings: ["BOOKING_DATA_PROVIDED_TOO_EARLY"] }));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: "v1" }] }, http);
    expect(r.ok).toBe(true);
    expect(r.ok && r.warning).toMatch(/sent too early/);
    expect(state.allocations[0]).toMatchObject({ vehicleIdentifier: "arr-1", httpStatus: 202 });
    expect(state.allocations[0].sentAt).not.toBeNull();
  });

  it("a failed PUT keeps the allocation here, not sent", async () => {
    const { http } = client(() => json(400, { errors: { error: "CANCELLED" }, warnings: [] }));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: null }] }, http);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/booking is cancelled.*HolidayTaxis does not have it/);
    expect(state.allocations[0]).toMatchObject({ driverId: "d1", httpStatus: 400, sentAt: null, deallocatedAt: null });
    expect(state.events.map((e) => e.type)).toEqual(["allocation"]);
  });

  it("a PUT with no answer is treated as possibly received", async () => {
    const { http } = client(() => {
      throw new TypeError("fetch failed");
    });
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: null }] }, http);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/may or may not have the driver.*send again/);
    expect(state.allocations[0].httpStatus).toBeNull();
    expect(state.allocations[0].sentAt).not.toBeNull();
  });

  it("refuses to assign on a cancelled booking and sends nothing", async () => {
    state.bookingStatus = "ACAN";
    const { http, calls } = client(() => json(200, {}));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: null }] }, http);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/is cancelled/) });
    expect(calls).toEqual([]);
    expect(state.allocations).toEqual([]);
  });

  it("refuses an inactive driver", async () => {
    const { http, calls } = client(() => json(200, {}));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d3", vehicleId: null }] }, http);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/inactive/) });
    expect(calls).toEqual([]);
  });

  it("refuses while another save on the booking holds the claim", async () => {
    state.lockFree = false;
    const { http, calls } = client(() => json(200, {}));
    const r = await assignJourney({ ...base, send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: null }] }, http);
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/being saved right now/) });
    expect(calls).toEqual([]);
  });

  it("sends all 13 vehicles of a 13-unit booking, then changes them with every DELETE first", async () => {
    const n = Array.from({ length: 13 }, (_, i) => i + 1);
    state.drivers = n.flatMap((i) => [`d${i}`, `e${i}`]).map((id) => ({ ...state.drivers[0], id, name: `Driver ${id}` }));
    const { http, calls } = client(() => json(200, { status: "OK", warnings: [] }));
    const path = (i: number) => `/bookings/TEST-111111/vehicles/arr-${i}`;

    const first = await assignJourney({ ...base, send: true, rows: n.map((i) => ({ allocationId: null, driverId: `d${i}`, vehicleId: null })) }, http);
    expect(first.ok).toBe(true);
    expect(calls).toEqual(n.map((i) => `PUT ${path(i)}`));

    calls.length = 0;
    const rows = state.allocations.map((a, i) => ({ allocationId: a.id, driverId: `e${i + 1}`, vehicleId: null }));
    expect((await assignJourney({ ...base, send: true, rows }, http)).ok).toBe(true);
    expect(calls).toEqual([...n.map((i) => `DELETE ${path(i)}`), ...n.map((i) => `PUT ${path(i + 13)}`)]);
  }, 30_000);

  it("says which vehicles lost their driver when a later DELETE fails", async () => {
    state.allocations = [
      alloc({ id: "a1", vehicleIdentifier: "arr-1" }),
      alloc({ id: "a2", vehicleIdentifier: "arr-2", driverId: "d2", vehicleId: null }),
    ];
    const { http, calls } = client((req) =>
      new URL(req.url).pathname.endsWith("arr-2") ? json(400, { errors: { error: "Boom" }, warnings: [] }) : json(200, { status: "OK", warnings: [] }),
    );
    const r = await assignJourney(
      {
        ...base,
        send: true,
        rows: [
          { allocationId: "a1", driverId: "d2", vehicleId: "v1" },
          { allocationId: "a2", driverId: "d1", vehicleId: null },
        ],
      },
      http,
    );
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Already removed before this failed: arr-1, so that vehicle has no driver now.*arr-2 keeps its current driver/);
    expect(calls).toEqual(["DELETE /bookings/TEST-111111/vehicles/arr-1", "DELETE /bookings/TEST-111111/vehicles/arr-2"]);
  });

  it("save without sending makes no call", async () => {
    const { http, calls } = client(() => json(200, {}));
    const r = await assignJourney({ ...base, send: false, rows: [{ allocationId: null, driverId: "d1", vehicleId: "v1" }] }, http);
    expect(r).toMatchObject({ ok: true, message: expect.stringMatching(/not sent to HolidayTaxis/) });
    expect(calls).toEqual([]);
    expect(state.allocations[0]).toMatchObject({ vehicleIdentifier: "arr-1", sentAt: null });
  });
});
