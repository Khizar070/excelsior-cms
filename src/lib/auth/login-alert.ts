import type { AlertMail } from "@/lib/mail";

// Text of the "new sign-in" alert (06-security.md). Pure, so it can be tested.

export interface LoginAlertInput {
  email: string;
  role: string;
  at: Date;
  ip: string | null;
  userAgent: string | null;
  twoFactorUsed: boolean;
}

export function loginAlertMail(i: LoginAlertInput): AlertMail {
  return {
    subject: "New sign-in to the booking portal",
    text: [
      `A new sign-in to the Excelsior booking portal.`,
      ``,
      `Account: ${i.email} (${i.role})`,
      `Time: ${i.at.toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "long" })}`,
      `IP address: ${i.ip ?? "unknown"}`,
      `Browser: ${(i.userAgent ?? "unknown").slice(0, 200)}`,
      `Two-factor: ${i.twoFactorUsed ? "used" : "not enabled"}`,
      ``,
      `If this was not you, disable the account and rotate secrets (docs/06-security.md, "If something goes wrong").`,
    ].join("\n"),
  };
}
