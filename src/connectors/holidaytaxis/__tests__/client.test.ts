import { describe, expect, it } from "vitest";
import { createHtxClient, errorCategory, htxPathSerializer } from "../client";
import type { ApiCallRecord } from "@/modules/audit/api-calls";

describe("htxPathSerializer", () => {
  it("keeps literal colons in search dates, as HolidayTaxis documents", () => {
    expect(
      htxPathSerializer("/bookings/search/since/{dateFrom}/until/{dateTo}/page/{pageNumber}", {
        dateFrom: "2026-01-01T00:00:00",
        dateTo: "2026-01-31T23:59:59",
        pageNumber: 2,
      }),
    ).toBe("/bookings/search/since/2026-01-01T00:00:00/until/2026-01-31T23:59:59/page/2");
  });
});

describe("errorCategory", () => {
  it("uses the first HolidayTaxis error key", async () => {
    const res = Response.json({ errors: { invalidstatus: "..." }, warnings: [] }, { status: 400 });
    expect(await errorCategory(res)).toBe("invalidstatus");
  });
  it("falls back to an HTTP class", async () => {
    expect(await errorCategory(new Response("x", { status: 429 }))).toBe("rate_limited");
    expect(await errorCategory(new Response("x", { status: 503 }))).toBe("server_error");
    expect(await errorCategory(new Response("x", { status: 404 }))).toBe("http_404");
    expect(await errorCategory(new Response("x", { status: 200 }))).toBeNull();
  });
});

describe("createHtxClient", () => {
  it("sends the required headers and logs the call without secrets", async () => {
    const seen: Request[] = [];
    const logged: ApiCallRecord[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (req: Request) => {
      seen.push(req);
      return Response.json({ booking: {}, warnings: [] });
    }) as typeof fetch;
    try {
      const client = createHtxClient({ baseUrl: "http://htx.test", apiKey: "secret-key", logCall: (r) => void logged.push(r) });
      await client.GET("/bookings/{bookingRef}", { params: { path: { bookingRef: "TEST-111111" } } });
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(seen).toHaveLength(1);
    expect(seen[0].headers.get("API_KEY")).toBe("secret-key");
    expect(seen[0].headers.get("VERSION")).toBe("2026-A");
    expect(seen[0].headers.get("Accept")).toBe("application/json");
    expect(logged).toEqual([
      { method: "GET", path: "/bookings/TEST-111111", httpStatus: 200, durationMs: expect.any(Number), errorCategory: null },
    ]);
    expect(JSON.stringify(logged)).not.toContain("secret-key");
  });
});
