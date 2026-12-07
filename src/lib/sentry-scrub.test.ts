import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { redactText, scrubBreadcrumb, scrubEvent, stripQuery } from "./sentry-scrub";

describe("redactText", () => {
  it("removes emails and UK/international phone numbers", () => {
    expect(redactText("mail jane.doe@example.com now")).toBe("mail [email] now");
    expect(redactText("call +44 7700 900123 or 07700 900123")).toBe("call [phone] or [phone]");
    expect(redactText("intl 0033 1 23 45 67 89")).toBe("intl [phone]");
  });
  it("keeps booking refs, dates and counts", () => {
    const text = "HTX-12345678 DEMO-100004 TEST-26767397 2026-12-08T10:00:00 took 1500 ms";
    expect(redactText(text)).toBe(text);
  });
});

describe("stripQuery", () => {
  it("drops search terms", () => {
    expect(stripQuery("https://cms.example/bookings?q=Smith#x")).toBe("https://cms.example/bookings");
    expect(stripQuery("/bookings/HTX-12345678")).toBe("/bookings/HTX-12345678");
  });
});

describe("scrubEvent", () => {
  it("removes user, cookies, bodies, query strings, extra data and frame variables", () => {
    const event = {
      type: undefined,
      message: "failed for jane@example.com",
      user: { id: "u1", email: "admin@example.com", ip_address: "1.2.3.4" },
      extra: { booking: { leadName: "Jane Doe" } },
      request: {
        method: "POST",
        url: "https://cms.example/bookings?q=Doe",
        cookies: { session: "secret" },
        data: { name: "Jane" },
        query_string: "q=Doe",
        headers: { cookie: "session=secret", "user-agent": "UA", "x-job-secret": "s" },
      },
      exception: {
        values: [{ type: "Error", value: "Phone +44 7700 900123 invalid", stacktrace: { frames: [{ vars: { phone: "07700900123" } }] } }],
      },
      breadcrumbs: [
        { category: "ui.click", message: "button[aria-label=Driver for Priya Shah]" },
        { category: "fetch", data: { url: "/api/x?q=Doe", method: "GET", body: "secret" } },
      ],
    } as unknown as ErrorEvent;

    const out = scrubEvent(event);
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.request).toEqual({ method: "POST", url: "https://cms.example/bookings", headers: { "user-agent": "UA" } });
    expect(out.message).toBe("failed for [email]");
    expect(out.exception?.values?.[0].value).toBe("Phone [phone] invalid");
    expect(out.exception?.values?.[0].stacktrace?.frames?.[0].vars).toBeUndefined();
    expect(out.breadcrumbs).toEqual([{ category: "fetch", data: { url: "/api/x", method: "GET" } }]);
  });
});

describe("scrubBreadcrumb", () => {
  it("drops UI breadcrumbs", () => {
    expect(scrubBreadcrumb({ category: "ui.input" })).toBeNull();
  });
});
