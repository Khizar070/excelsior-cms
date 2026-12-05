import { describe, expect, it } from "vitest";
import { contractStart, hourlyWindow, monthlyWindows } from "../sync";

const d = (s: string) => new Date(s);

describe("hourlyWindow", () => {
  it("starts at last success minus the overlap", () => {
    const w = hourlyWindow(d("2026-12-06T10:00:00Z"), d("2026-12-06T11:00:00Z"), 2);
    expect(w).toEqual({ from: d("2026-12-06T08:00:00Z"), to: d("2026-12-06T11:00:00Z") });
  });

  it("looks back 24 hours on the first run", () => {
    const w = hourlyWindow(null, d("2026-12-06T11:00:00Z"), 2);
    expect(w.from).toEqual(d("2026-12-05T11:00:00Z"));
  });
});

describe("monthlyWindows", () => {
  it("splits into calendar months, each ending one second before the next", () => {
    const w = monthlyWindows(d("2026-10-15T00:00:00Z"), d("2026-12-06T09:30:00Z"));
    expect(w).toEqual([
      { from: d("2026-10-15T00:00:00Z"), to: d("2026-10-31T23:59:59Z") },
      { from: d("2026-11-01T00:00:00Z"), to: d("2026-11-30T23:59:59Z") },
      { from: d("2026-12-01T00:00:00Z"), to: d("2026-12-06T09:30:00Z") },
    ]);
  });

  it("handles year boundaries and an empty range", () => {
    expect(monthlyWindows(d("2026-12-20T00:00:00Z"), d("2027-01-02T00:00:00Z"))).toHaveLength(2);
    expect(monthlyWindows(d("2026-12-06T00:00:00Z"), d("2026-12-06T00:00:00Z"))).toEqual([]);
  });
});

describe("contractStart", () => {
  it("parses YYYY-MM-DD as UTC midnight", () => {
    expect(contractStart("2026-11-01")).toEqual(d("2026-11-01T00:00:00Z"));
  });
  it("rejects missing or malformed values", () => {
    expect(() => contractStart(undefined)).toThrow();
    expect(() => contractStart("01/11/2026")).toThrow();
  });
});
