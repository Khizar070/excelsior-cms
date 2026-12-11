"use server";

import QRCode from "qrcode";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signOut } from "@/auth";
import {
  beginTwoFactor,
  changePassword,
  confirmTwoFactor,
  regenerateRecoveryCodes,
  signOutEverywhere,
  turnOffTwoFactor,
  updateProfile,
  type AccountResult,
} from "@/lib/auth/account";
import { PASSWORD_MAX_LENGTH } from "@/lib/auth/password-rules";
import { getActionUser } from "@/lib/auth/session";
import { UNAUTHORISED, type Unauthorised } from "@/lib/auth/unauthorised";
import { alertRecipient, isMailConfigured, sendAlert } from "@/lib/mail";
import { setSetting, SettingKey } from "@/lib/settings";
import { db } from "@/lib/db";
import { alertEmailSchema, passwordFormSchema, profileFormSchema } from "./schemas";

const invalid = (message = "Check the form and try again"): AccountResult => ({ ok: false, message });

export async function updateProfileAction(input: unknown): Promise<AccountResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = profileFormSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const r = await updateProfile(user.id, parsed.data);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// Sign-outs never redirect from the server action: Next.js would fetch /login from its own host,
// which Hostinger blocks. The client goes to /login with a full page load instead.

/** On success the session is ended; the form then loads /login. */
export async function changePasswordAction(input: unknown): Promise<AccountResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = passwordFormSchema.safeParse(input);
  if (!parsed.success) return invalid();
  const r = await changePassword(user.id, parsed.data);
  if (!r.ok) return r;
  await signOut({ redirect: false });
  return r;
}

export async function signOutEverywhereAction(): Promise<void | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  await signOutEverywhere(user.id);
  await signOut({ redirect: false });
}

export interface TwoFactorSetup {
  token: string;
  secret: string;
  qrDataUrl: string;
}

export async function beginTwoFactorAction(): Promise<AccountResult<{ setup: TwoFactorSetup }> | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  if (user.twoFactorEnabled) return { ok: false, message: "Two-factor authentication is already on" };
  const { token, uri, secret } = beginTwoFactor(user.email);
  const svg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return {
    ok: true,
    message: "Scan the code",
    setup: { token, secret, qrDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` },
  };
}

const tokenCode = z.object({ token: z.string().min(1).max(2000), code: z.string().trim().regex(/^\d{6}$/) });
const secondFactor = z.string().trim().min(6).max(40);

export async function confirmTwoFactorAction(input: unknown): Promise<AccountResult<{ recoveryCodes: string[] }> | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = tokenCode.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter the 6-digit code from the app", field: "code" };
  const r = await confirmTwoFactor(user.id, parsed.data);
  if (r.ok) revalidatePath("/settings");
  return r;
}

export async function regenerateRecoveryCodesAction(input: unknown): Promise<AccountResult<{ recoveryCodes: string[] }> | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = z.object({ code: secondFactor }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a code from the app or a recovery code", field: "code" };
  const r = await regenerateRecoveryCodes(user.id, parsed.data);
  if (r.ok) revalidatePath("/settings");
  return r;
}

export async function turnOffTwoFactorAction(input: unknown): Promise<AccountResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const parsed = z
    .object({ password: z.string().min(1).max(PASSWORD_MAX_LENGTH), code: secondFactor })
    .safeParse(input);
  if (!parsed.success) return invalid("Enter your password and a code");
  const r = await turnOffTwoFactor(user.id, parsed.data);
  if (r.ok) revalidatePath("/settings");
  return r;
}

export async function saveAlertEmailAction(input: unknown): Promise<AccountResult<{ recipient: string }> | Unauthorised> {
  if (!(await getActionUser())) return UNAUTHORISED;
  const parsed = alertEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Enter a valid email address", field: "email" };
  const email = parsed.data.email;
  if (email) await setSetting(SettingKey.alertEmailTo, email);
  else await db.setting.deleteMany({ where: { key: SettingKey.alertEmailTo } });
  revalidatePath("/settings");
  return { ok: true, message: email ? "Alert address saved" : "Alert address reset to the default", recipient: await alertRecipient() };
}

export async function sendTestAlertAction(): Promise<AccountResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  if (!isMailConfigured()) return { ok: false, message: "Email is not set up on the server (SMTP settings missing)" };
  const ok = await sendAlert({
    subject: "Test alert",
    text: `This is a test alert from the Excelsior booking portal, sent by ${user.name} from Settings. Alerts arrive at this address.`,
  });
  return ok
    ? { ok: true, message: `Test email sent to ${await alertRecipient()}` }
    : { ok: false, message: "The email could not be sent. Check the SMTP settings." };
}
