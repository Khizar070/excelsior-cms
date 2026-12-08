import { describe, expect, it } from "vitest";
import { pickupPassed, travelsWithin } from "@/modules/bookings/pending";
import { formatMoney, formatPassengerPhone, formatPax, formatPaxTotal, formatSystem, formatTravel, formatTravelTime, formatVehicleName } from "./format";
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
    expect(formatPax(3, 0, 0)).toBe("3 adults");
    expect(formatPax(1, 1, 1)).toBe("1 adult, 1 child, 1 infant");
    expect(formatPax(4, 2, 0)).toBe("4 adults, 2 children");
    expect(formatPax(2, 0, 2)).toBe("2 adults, 2 infants");
    expect(formatPaxTotal(4, 2, 1)).toBe("7 pax");
  });

  it("keeps vehicle size ranges on one line", () => {
    expect(formatVehicleName("Private Standard Car 1 - 3")).toBe("Private Standard Car 1⁠–⁠3");
    expect(formatVehicleName("Private Minibus 1-8")).toBe("Private Minibus 1⁠–⁠8");
    expect(formatVehicleName(null)).toBeNull();
  });

  it("formats passenger phones like driver phones", () => {
    expect(formatPassengerPhone("+447700900204")).toBe("+44 7700 900204");
    expect(formatPassengerPhone("07700 900204")).toBe("+44 7700 900204");
    expect(formatPassengerPhone("0033 6 12 34 56 78")).toBe("+33612345678");
    expect(formatPassengerPhone("ask at desk")).toBe("ask at desk");
  });
});

describe("24-hour flag", () => {
  it("compares UK wall-clock now with local pickup times", () => {
    const now = wallClock(new Date("2026-07-01T12:00:00Z"), "Europe/London"); // 13:00 BST
    expect(now.toISOString()).toBe("2026-07-01T13:00:00.000Z");
    const at = (s: string) => parseNaiveDateTime(s).date;
    expect(travelsWithin(at("2026-07-02T12:59:00"), now)).toBe(true);
    expect(travelsWithin(at("2026-07-02T13:01:00"), now)).toBe(false);
    expect(travelsWithin(at("2026-07-01T09:00:00"), now)).toBe(false); // already past: not "within 24 h"
    expect(pickupPassed(at("2026-07-01T09:00:00"), now)).toBe(true);
    expect(pickupPassed(at("2026-07-01T13:30:00"), now)).toBe(false);
    expect(travelsWithin(null, now)).toBe(false);
    expect(pickupPassed(null, now)).toBe(false);
  });
});
