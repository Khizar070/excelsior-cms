import { describe, expect, it } from "vitest";
import { isAuthorisedJobRequest, secretsMatch } from "./job-auth";
import { addDays, dateInZone, formatNaiveUtc, parseNaiveDateTime, parseUtc } from "./time";

describe("time", () => {
  it("parses naive date-times with or without seconds, without shifting", () => {
    expect(parseNaiveDateTime("2026-03-29T01:30").text).toBe("2026-03-29T01:30:00");
    expect(parseNaiveDateTime("2026-03-29T01:30:15").date.toISOString()).toBe("2026-03-29T01:30:15.000Z");
  });

  it("rejects impossible or malformed values", () => {
    expect(() => parseNaiveDateTime("2026-02-30T10:00:00")).toThrow();
    expect(() => parseNaiveDateTime("2026-01-01 10:00")).toThrow();
    expect(() => parseNaiveDateTime("2026-01-01T10:00:00Z")).toThrow();
  });

  it("parses UTC system dates and passes null through", () => {
    expect(parseUtc("2026-01-07T21:18:33")).toEqual(new Date("2026-01-07T21:18:33Z"));
    expect(parseUtc(null)).toBeNull();
  });

  it("formats search dates and calendar helpers", () => {
    expect(formatNaiveUtc(new Date("2026-12-06T10:05:09.123Z"))).toBe("2026-12-06T10:05:09");
    expect(dateInZone(new Date("2026-07-01T23:30:00Z"), "Europe/London")).toBe("2026-07-02");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("job auth", () => {
  it("compares secrets in constant time, including different lengths", () => {
    expect(secretsMatch("abc", "abc")).toBe(true);
    expect(secretsMatch("abc", "abcd")).toBe(false);
    expect(secretsMatch("", "abc")).toBe(false);
    expect(secretsMatch("abc", undefined)).toBe(false);
  });

  it("reads the secret only from the x-job-secret header", () => {
    const ok = new Request("http://x/api/jobs/sync", { method: "POST", headers: { "x-job-secret": "s3cret" } });
    const inQuery = new Request("http://x/api/jobs/sync?x-job-secret=s3cret", { method: "POST" });
    expect(isAuthorisedJobRequest(ok, "s3cret")).toBe(true);
    expect(isAuthorisedJobRequest(inQuery, "s3cret")).toBe(false);
  });
});
