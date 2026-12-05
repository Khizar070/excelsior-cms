import { CredentialsSignin } from "next-auth";
import { z } from "zod";
import { db } from "@/lib/db";
import { sendAlert } from "@/lib/mail";
import { verifyPassword } from "./password";
import { clientIp, isThrottled, recordAttempt } from "./throttle";
import { verifySecondFactor } from "./two-factor";

// Credentials check for Auth.js. Error codes reach the login form; their messages stay generic
// and never say whether an email exists.

export class InvalidLogin extends CredentialsSignin {
  code = "invalid";
}
export class Throttled extends CredentialsSignin {
  code = "throttled";
}
export class OtpRequired extends CredentialsSignin {
  code = "otp_required";
}
export class OtpInvalid extends CredentialsSignin {
  code = "otp_invalid";
}

export const LOGIN_ERROR_CODES = ["invalid", "throttled", "otp_required", "otp_invalid"] as const;
export type LoginErrorCode = (typeof LOGIN_ERROR_CODES)[number];

const input = z.object({
  email: z.string().trim().toLowerCase().max(191).pipe(z.email()),
  password: z.string().min(1).max(256),
  code: z.string().trim().max(32).optional().transform((v) => v || undefined),
});

export interface AuthorizedUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "operator";
  sessionVersion: number;
}

export async function authorizeCredentials(raw: unknown, request: Request): Promise<AuthorizedUser> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) throw new InvalidLogin();
  const { email, password, code } = parsed.data;
  const ip = clientIp(request.headers);

  if (await isThrottled(email, ip)) throw new Throttled();

  const user = await db.user.findUnique({ where: { email } });
  const passwordOk = await verifyPassword(user?.passwordHash, password);
  if (!user || !passwordOk || !user.active) {
    await recordAttempt(email, ip, false);
    throw new InvalidLogin();
  }

  if (user.totpEnabledAt) {
    // Correct password but no code yet: ask for it. Not a failure.
    if (!code) throw new OtpRequired();
    if (!(await verifySecondFactor(user, code))) {
      await recordAttempt(email, ip, false);
      throw new OtpInvalid();
    }
  }

  await recordAttempt(email, ip, true);
  const now = new Date();
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });

  // Alert on every new login. Not awaited, so a slow mail server never delays sign-in.
  void sendAlert({
    subject: "New sign-in to the booking portal",
    text: [
      `A new sign-in to the Excelsior booking portal.`,
      ``,
      `Account: ${user.email} (${user.role})`,
      `Time: ${now.toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "long" })}`,
      `IP address: ${ip ?? "unknown"}`,
      `Browser: ${(request.headers.get("user-agent") ?? "unknown").slice(0, 200)}`,
      `Two-factor: ${user.totpEnabledAt ? "used" : "not enabled"}`,
      ``,
      `If this was not you, disable the account and rotate secrets (docs/06-security.md, "If something goes wrong").`,
    ].join("\n"),
  });

  return { id: user.id, name: user.name, email: user.email, role: user.role, sessionVersion: user.sessionVersion };
}
