import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchNotes, sendUpdate } from "../actions";
import { createHtxClient } from "../client";
import {
  buildQueryBody,
  buildReconfirmBody,
  queryBlocked,
  queryProblems,
  reconfirmProblems,
  type QueryContext,
} from "../requests";

// Local wall-clock values are stored in UTC fields (see lib/time).
const at = (s: string) => new Date(`${s}Z`);

const ctx = (over: Partial<QueryContext> = {}): QueryContext => ({
  hasArrival: true,
  hasDeparture: true,
  arrivalPickupAt: at("2026-12-06T14:35:00"),
  departurePickupAt: at("2026-12-13T05:45:00"),
  nowLocal: at("2026-12-06T15:00:00"),
  ...over,
});

describe("reconfirm pickup body", () => {
  const input = {
    pickupLocal: "2026-12-13T05:30",
    accommodation: " Demo Hotel ",
    address1: "1 Demo Street",
    address2: "",
    address3: "London",
  };

  it("sends accommodation, address lines 1-3 and departure.pickupdate together", () => {
    expect(buildReconfirmBody(input)).toEqual({
      newpickupaccom: "Demo Hotel",
      newpickupaddress1: "1 Demo Street",
      newpickupaddress2: null,
      newpickupaddress3: "London",
      departure: { pickupdate: "2026-12-13T05:30:00" },
    });
  });

  it("requires a time, accommodation and the first address line", () => {
    expect(reconfirmProblems(input)).toEqual([]);
    expect(reconfirmProblems({ ...input, pickupLocal: "2026-12-13T" })).toContain("Enter the pickup date and time.");
    expect(reconfirmProblems({ ...input, accommodation: " " })).toHaveLength(1);
    expect(reconfirmProblems({ ...input, address1: "" })).toHaveLength(1);
  });
});

describe("booking queries", () => {
  it("sends one query type per request, as a one-element notes array", () => {
    expect(buildQueryBody("flightnoquery", "")).toEqual({ notes: [{ flightnoquery: 1 }] });
    expect(buildQueryBody("wrongresort", " Hotel is in Kent ")).toEqual({
      notes: [{ wrongresort: 1, notecontent: "Hotel is in Kent" }],
    });
    expect(buildQueryBody("general", "Please call")).toEqual({ notes: [{ notecontent: "Please call" }] });
  });

  it("requires notecontent for wrongresort, ratediscrepancy and general", () => {
    for (const t of ["wrongresort", "ratediscrepancy", "general"]) {
      expect(queryProblems(t, "  ", ctx())).toContain("A note is required for this query type.");
      expect(queryProblems(t, "Details", ctx())).toEqual([]);
    }
    expect(queryProblems("flightnoquery", "", ctx())).toEqual([]);
    expect(queryProblems("nonsense", "x", ctx())).toEqual(["Choose a query type."]);
  });

  it("blocks a no-show before the journey's pickup time", () => {
    expect(queryBlocked("noshowarrival", ctx())).toBeNull(); // 14:35 has passed at 15:00
    expect(queryBlocked("noshowdeparture", ctx())).toBe("Allowed only after the departure pickup time.");
    expect(queryBlocked("noshowarrival", ctx({ nowLocal: at("2026-12-06T14:34:00") }))).toMatch(/only after/);
    expect(queryBlocked("noshowdeparture", ctx({ hasDeparture: false, departurePickupAt: null }))).toMatch(/no departure/);
    expect(queryBlocked("noshowarrival", ctx({ arrivalPickupAt: null }))).toMatch(/only after/);
  });
});

describe("update and notes calls", () => {
  afterEach(() => vi.unstubAllGlobals());

  function client(respond: () => Response) {
    const calls: Request[] = [];
    vi.stubGlobal("fetch", async (req: Request) => {
      calls.push(req);
      return respond();
    });
    return { http: createHtxClient({ baseUrl: "http://htx.test", apiKey: "k", logCall: () => {} }), calls };
  }

  it("PUTs the query body once and returns the booking", async () => {
    const { http, calls } = client(() => new Response(JSON.stringify({ booking: { general: { ref: "X" } } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const r = await sendUpdate("DEMO-1", buildQueryBody("flightnoquery", ""), http);
    expect(r.ok).toBe(true);
    expect(r.data).toEqual({ booking: { general: { ref: "X" } } });
    expect(calls).toHaveLength(1);
    expect(await calls[0]!.json()).toEqual({ notes: [{ flightnoquery: 1 }] });
  });

  it("GETs notes and reports failures without throwing", async () => {
    const { http, calls } = client(() => new Response(JSON.stringify({ errors: { notfound: "No booking" } }), { status: 404, headers: { "Content-Type": "application/json" } }));
    const r = await fetchNotes("DEMO-1", http);
    expect(r.ok).toBe(false);
    expect(r.category).toBe("notfound");
    expect(new URL(calls[0]!.url).pathname).toBe("/bookings/notes/DEMO-1");
  });
});
