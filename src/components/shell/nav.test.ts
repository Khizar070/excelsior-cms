import { describe, expect, it } from "vitest";
import { isActive, NAV_ITEMS, pageTitle } from "./nav";

describe("nav", () => {
  it("has the four mobile tabs from the design system, in order", () => {
    expect(NAV_ITEMS.filter((i) => i.tab).map((i) => i.label)).toEqual(["Dashboard", "Pending", "Day sheet", "Bookings"]);
  });

  it("matches the dashboard only on / and sections by prefix", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/bookings", "/")).toBe(false);
    expect(isActive("/bookings/HTX-12345678", "/bookings")).toBe(true);
    expect(isActive("/bookingsx", "/bookings")).toBe(false);
  });

  it("titles pages from the nav", () => {
    expect(pageTitle("/day")).toBe("Day sheet");
    expect(pageTitle("/bookings/HTX-1")).toBe("Bookings");
  });
});
