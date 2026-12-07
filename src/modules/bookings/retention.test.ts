import { describe, expect, it } from "vitest";
import { DEFAULT_RETENTION_MONTHS, retentionCutoffs, retentionMonths, subtractMonths } from "./retention";

describe("retentionMonths", () => {
  it("defaults to 12 and rejects bad values", () => {
    expect(retentionMonths(undefined)).toBe(DEFAULT_RETENTION_MONTHS);
    expect(retentionMonths("")).toBe(DEFAULT_RETENTION_MONTHS);
    expect(retentionMonths("0")).toBe(DEFAULT_RETENTION_MONTHS);
    expect(retentionMonths("1.5")).toBe(DEFAULT_RETENTION_MONTHS);
    expect(retentionMonths("24")).toBe(24);
  });
});

describe("subtractMonths", () => {
  it("goes back whole calendar months", () => {
    expect(subtractMonths(new Date("2026-12-08T10:00:00Z"), 12).toISOString()).toBe("2025-12-08T10:00:00.000Z");
    expect(subtractMonths(new Date("2026-03-15T00:00:00Z"), 3).toISOString()).toBe("2025-12-15T00:00:00.000Z");
  });
  it("clamps to the end of a shorter month", () => {
    expect(subtractMonths(new Date("2026-03-31T12:00:00Z"), 1).toISOString()).toBe("2026-02-28T12:00:00.000Z");
  });
});

describe("retentionCutoffs", () => {
  it("uses UK wall-clock time for travel dates and UTC for system dates", () => {
    // 23:30 UTC on 30 Jun = 00:30 BST on 1 Jul
    const { travel, system } = retentionCutoffs(new Date("2026-06-30T23:30:00Z"), 12);
    expect(travel.toISOString()).toBe("2025-07-01T00:30:00.000Z");
    expect(system.toISOString()).toBe("2025-06-30T23:30:00.000Z");
  });
});
