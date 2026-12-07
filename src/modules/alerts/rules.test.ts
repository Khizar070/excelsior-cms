import { describe, expect, it } from "vitest";
import { ALERT_REPEAT_MS, decideAlert, isSyncStale, parseAlertState, STALE_SYNC_MS } from "./rules";

const t0 = new Date("2026-12-08T10:00:00Z");
const later = (ms: number) => new Date(t0.getTime() + ms);

describe("decideAlert", () => {
  it("sends when a condition becomes active", () => {
    const r = decideAlert(undefined, { active: true, keys: ["failed"] }, t0);
    expect(r.send).toBe(true);
    expect(r.next).toEqual({ sentAt: t0.toISOString(), keys: ["failed"] });
  });

  it("does not repeat within the interval, repeats after it", () => {
    const prev = { sentAt: t0.toISOString(), keys: ["failed"] };
    expect(decideAlert(prev, { active: true, keys: ["failed"] }, later(ALERT_REPEAT_MS - 1)).send).toBe(false);
    expect(decideAlert(prev, { active: true, keys: ["failed"] }, later(ALERT_REPEAT_MS)).send).toBe(true);
  });

  it("sends at once when a new item appears (a new pending ref)", () => {
    const prev = { sentAt: t0.toISOString(), keys: ["HTX-100001"] };
    const r = decideAlert(prev, { active: true, keys: ["HTX-100001", "HTX-100002"] }, later(60_000));
    expect(r.send).toBe(true);
    expect(r.next?.keys).toEqual(["HTX-100001", "HTX-100002"]);
  });

  it("does not send when items only drop out, and keeps the record", () => {
    const prev = { sentAt: t0.toISOString(), keys: ["HTX-100001", "HTX-100002"] };
    const r = decideAlert(prev, { active: true, keys: ["HTX-100002"] }, later(60_000));
    expect(r.send).toBe(false);
    expect(r.next).toBe(prev);
  });

  it("clears when the condition ends, so the next occurrence alerts immediately", () => {
    const prev = { sentAt: t0.toISOString(), keys: ["failed"] };
    expect(decideAlert(prev, { active: false, keys: [] }, later(60_000))).toEqual({ send: false, next: undefined });
    expect(decideAlert(undefined, { active: true, keys: ["failed"] }, later(120_000)).send).toBe(true);
  });
});

describe("isSyncStale", () => {
  it("is quiet before any run exists", () => {
    expect(isSyncStale(null, false, t0)).toBe(false);
  });
  it("is stale when runs exist but none succeeded", () => {
    expect(isSyncStale(null, true, t0)).toBe(true);
  });
  it("is stale only after 3 hours", () => {
    expect(isSyncStale(new Date(t0.getTime() - STALE_SYNC_MS), true, t0)).toBe(false);
    expect(isSyncStale(new Date(t0.getTime() - STALE_SYNC_MS - 1000), true, t0)).toBe(true);
  });
});

describe("parseAlertState", () => {
  it("tolerates missing or broken JSON", () => {
    expect(parseAlertState(null)).toEqual({});
    expect(parseAlertState("{nope")).toEqual({});
    expect(parseAlertState("[1]")).toEqual({});
    expect(parseAlertState('{"sync_failed":{"sentAt":"x","keys":[]}}')).toHaveProperty("sync_failed");
  });
});
