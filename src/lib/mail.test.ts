import nodemailer from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Builds real messages with nodemailer's stream transport (no network) to prove the alert and
// login emails still build after the nodemailer 10 upgrade.

vi.mock("@/lib/settings", () => ({
  SettingKey: { alertEmailTo: "alert_email_to" },
  getSetting: vi.fn(async () => null),
}));

const { buildAlertMessage, sendAlert, setMailTransportForTests, DEFAULT_ALERT_EMAIL } = await import("./mail");
const { loginAlertMail } = await import("./auth/login-alert");

function streamTransport() {
  return nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
}

async function build(mail: { subject: string; text: string }) {
  const info = await streamTransport().sendMail(buildAlertMessage(mail, "noreply@example.test", "ops@example.test"));
  return (info.message as Buffer).toString("utf8");
}

describe("alert emails (nodemailer stream transport)", () => {
  it("builds a plain-text alert with prefixed subject and addresses", async () => {
    const raw = await build({ subject: "HolidayTaxis sync failed", text: "Errors:\n- HTX-12345678 [booking/notfound] GET booking returned HTTP 404" });
    expect(raw).toMatch(/^From: noreply@example\.test$/m);
    expect(raw).toMatch(/^To: ops@example\.test$/m);
    expect(raw).toMatch(/^Subject: \[Excelsior CMS\] HolidayTaxis sync failed$/m);
    expect(raw).toMatch(/^Content-Type: text\/plain; charset=utf-8$/m);
    expect(raw).toContain("HTX-12345678 [booking/notfound]");
    expect(raw).not.toMatch(/text\/html|Content-Disposition: attachment/);
  });

  it("builds the login alert", async () => {
    const mail = loginAlertMail({
      email: "admin@example.test",
      role: "admin",
      at: new Date("2026-12-08T10:15:00Z"),
      ip: "203.0.113.7",
      userAgent: "Mozilla/5.0 Test",
      twoFactorUsed: true,
    });
    expect(mail.subject).toBe("New sign-in to the booking portal");
    expect(mail.text).toContain("Account: admin@example.test (admin)");
    expect(mail.text).toContain("IP address: 203.0.113.7");
    expect(mail.text).toContain("Two-factor: used");
    expect(mail.text).toContain("8 December 2026 at 10:15:00 GMT");
    const raw = await build(mail);
    expect(raw).toMatch(/^Subject: \[Excelsior CMS\] New sign-in to the booking portal$/m);
    expect(raw).toMatch(/^Content-Type: text\/plain; charset=utf-8$/m);
    // Body lines may be soft-wrapped (quoted-printable); undo that before checking content.
    expect(raw.replace(/=\n/g, "")).toContain("Account: admin@example.test (admin)");
  });

  it("encodes non-ASCII text safely", async () => {
    const raw = await build({ subject: "Pickup 14:35 → 16:10", text: "Café pickup at 14:35" });
    expect(raw).toMatch(/^Subject: =\?UTF-8\?/m);
    expect(raw).toMatch(/Content-Transfer-Encoding: quoted-printable/);
  });
});

describe("sendAlert", () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_USER = "noreply@example.test";
    process.env.SMTP_PASS = "x";
    process.env.ALERT_EMAIL_FROM = "noreply@example.test";
    delete process.env.ALERT_EMAIL_TO;
  });
  afterEach(() => {
    process.env = { ...env };
    setMailTransportForTests(undefined);
  });

  it("sends through the transport to the default recipient", async () => {
    const t = streamTransport();
    const spy = vi.spyOn(t, "sendMail");
    setMailTransportForTests(t);
    expect(await sendAlert({ subject: "Test alert", text: "hello" })).toBe(true);
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ to: DEFAULT_ALERT_EMAIL, subject: "[Excelsior CMS] Test alert" }));
  });

  it("skips without SMTP and never throws on transport errors", async () => {
    delete process.env.SMTP_HOST;
    expect(await sendAlert({ subject: "x", text: "y" })).toBe(false);
    process.env.SMTP_HOST = "smtp.example.test";
    const t = streamTransport();
    vi.spyOn(t, "sendMail").mockRejectedValueOnce(new Error("boom"));
    setMailTransportForTests(t);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendAlert({ subject: "x", text: "y" })).toBe(false);
  });
});
