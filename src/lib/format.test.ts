import { describe, expect, it } from "vitest";
import { travelsWithin } from "@/modules/bookings/pending";
import { formatMoney, formatPax, formatSystem, formatTravel, formatTravelTime } from "./format";
import { parseNaiveDateTime, wallClock } from "./time";

describe("format", () => {
  it("shows travel times exactly as received", () => {
    const d = parseNaiveDateTime("2026-12-06T14:35:00").date;
    expect(formatTravel(d)).toBe("Sun 6 Dec, 14:35");
    expect(formatTravelTime(d)).toBe("14:35");
    expect(formatTravel(null)).toBe("Time not set");
  });

  it("shows UTC system times in UK time (BST in summer)", () => {
    expect(formatSystem(new Date("2026-07-01T12:00:00Z"))).toBe("Wed 1 Jul, 13:00");
    expect(formatSystem(new Date("2026-12-01T12:00:00Z"))).toBe("Tue 1 Dec, 12:00");
  });

  it("formats money from minor units and passenger counts", () => {
    expect(formatMoney(12780, 2, "EUR")).toBe("€127.80");
    expect(formatMoney(-1500, 2, "GBP")).toBe("-£15.00");
    expect(formatPax(2, 1, 0)).toBe("2 A, 1 C");
    expect(formatPax(4, 2, 1)).toBe("4 A, 2 C, 1 I");
  });
});

describe("24-hour flag", () => {
  it("compares UK wall-clock now with local pickup times", () => {
    const now = wallClock(new Date("2026-07-01T12:00:00Z"), "Europe/London"); // 13:00 BST
    expect(now.toISOString()).toBe("2026-07-01T13:00:00.000Z");
    const at = (s: string) => parseNaiveDateTime(s).date;
    expect(travelsWithin(at("2026-07-02T12:59:00"), now)).toBe(true);
    expect(travelsWithin(at("2026-07-02T13:01:00"), now)).toBe(false);
    expect(travelsWithin(at("2026-07-01T09:00:00"), now)).toBe(true); // already past: still urgent
    expect(travelsWithin(null, now)).toBe(false);
  });
});
