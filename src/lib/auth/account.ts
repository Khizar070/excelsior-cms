import { db } from "@/lib/db";
import { sendAlert } from "@/lib/mail";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { open, seal } from "./secret-box";
import { createTotpSecret, enableTwoFactor, generateRecoveryCodes, hashRecoveryCode, verifySecondFactor } from "./two-factor";

/** A 2FA setup must be finished within this time. */
const SETUP_TTL_MS = 15 * 60 * 1000;

// Account self-service for Settings (08-screens.md section 10). Every sensitive change asks for the
// current password or a 2FA code, emails the alert address, and changes that should end other
// sessions bump session_version.

export type AccountResult<T = object> =
  | ({ ok: true; message: string } & T)
  | { ok: false; message: string; field?: string };

export async function getAccount(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, totpEnabledAt: true, lastLoginAt: true, createdAt: true },
  });
  if (!user) return null;
  const recoveryLeft = user.totpEnabledAt ? await db.recoveryCode.count({ where: { userId, usedAt: null } }) : 0;
  return { ...user, recoveryLeft };
}

function alert(subject: string, email: string, line: string) {
  const time = new Date().toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "long" });
  void sendAlert({
    subject,
    text: [line, "", `Account: ${email}`, `Time: ${time}`, "", "If this was not you, follow docs/06-security.md, \"If something goes wrong\"."].join("\n"),
  });
}

async function checkPassword(userId: string, password: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true, email: true } });
  return user && (await verifyPassword(user.passwordHash, password)) ? user : null;
}

export async function updateProfile(
  userId: string,
  input: { name: string; email: string; currentPassword: string },
): Promise<AccountResult> {
  const current = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!current) return { ok: false, message: "Account not found" };
  const email = input.email.trim().toLowerCase();
  const emailChanged = email !== current.email;
  if (emailChanged) {
    if (!(await checkPassword(userId, input.currentPassword))) {
      return { ok: false, message: "Enter your current password to change the email address", field: "currentPassword" };
    }
    const taken = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (taken && taken.id !== userId) return { ok: false, message: "That email address is used by another account", field: "email" };
  }
  await db.user.update({ where: { id: userId }, data: { name: input.name.trim(), email } });
  if (emailChanged) alert("Sign-in email changed", email, `The sign-in email was changed from ${current.email} to ${email}.`);
  return { ok: true, message: emailChanged ? "Profile saved. Use the new email next time you sign in." : "Profile saved" };
}

/** Change the password and end every session (this one included). */
export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<AccountResult> {
  const user = await checkPassword(userId, input.currentPassword);
  if (!user) return { ok: false, message: "Current password is incorrect", field: "currentPassword" };
  const problem = passwordProblem(input.newPassword);
  if (problem) return { ok: false, message: problem, field: "newPassword" };
  if (input.newPassword === input.currentPassword) {
    return { ok: false, message: "Choose a password you have not used here", field: "newPassword" };
  }
  await db.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(input.newPassword), sessionVersion: { increment: 1 } },
  });
  alert("Password changed", user.email, "The portal password was changed. Every session was signed out.");
  return { ok: true, message: "Password changed. Sign in again with the new password." };
}

/** End every session of this user (this one included). */
export async function signOutEverywhere(userId: string) {
  await db.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}

// ───────────────────────── Two-factor ─────────────────────────

/**
 * Start 2FA setup: a new secret, its otpauth URI, and the secret sealed (AES-GCM) as a token the
 * browser sends back with the first code. The browser never chooses the secret, and nothing is
 * saved until a code proves the app works.
 */
export function beginTwoFactor(email: string) {
  const { secretBase32, uri } = createTotpSecret(email);
  return { token: seal(`${email}|${secretBase32}|${Date.now()}`), uri, secret: secretBase32 };
}

export async function confirmTwoFactor(
  userId: string,
  input: { token: string; code: string },
): Promise<AccountResult<{ recoveryCodes: string[] }>> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, totpEnabledAt: true } });
  if (!user) return { ok: false, message: "Account not found" };
  if (user.totpEnabledAt) return { ok: false, message: "Two-factor authentication is already on" };
  let secret: string;
  try {
    const [email, s, at] = open(input.token).split("|");
    if (email !== user.email || !s || !(Date.now() - Number(at) < SETUP_TTL_MS)) throw new Error("mismatch");
    secret = s;
  } catch {
    return { ok: false, message: "This setup has expired. Start again." };
  }
  const codes = await enableTwoFactor(userId, secret, input.code.trim());
  if (!codes) return { ok: false, message: "That code is not right. Check the time on your phone and try the newest code.", field: "code" };
  alert("Two-factor authentication turned on", user.email, "Two-factor authentication was turned on for the portal account.");
  return { ok: true, message: "Two-factor authentication is on", recoveryCodes: codes };
}

/** A current 6-digit code or an unused recovery code (used up), as at sign-in. */
async function checkSecondFactor(userId: string, code: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, totpSecretEnc: true, totpLastStep: true } });
  return !!user?.totpSecretEnc && verifySecondFactor(user, code);
}

export async function regenerateRecoveryCodes(
  userId: string,
  input: { code: string },
): Promise<AccountResult<{ recoveryCodes: string[] }>> {
  if (!(await checkSecondFactor(userId, input.code))) return { ok: false, message: "That code is not right", field: "code" };
  const codes = generateRecoveryCodes();
  await db.$transaction([
    db.recoveryCode.deleteMany({ where: { userId } }),
    db.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })) }),
  ]);
  return { ok: true, message: "New recovery codes created. The old ones no longer work.", recoveryCodes: codes };
}

export async function turnOffTwoFactor(userId: string, input: { password: string; code: string }): Promise<AccountResult> {
  const user = await checkPassword(userId, input.password);
  if (!user) return { ok: false, message: "Password is incorrect", field: "password" };
  if (!(await checkSecondFactor(userId, input.code))) return { ok: false, message: "That code is not right", field: "code" };
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } }),
    db.recoveryCode.deleteMany({ where: { userId } }),
  ]);
  alert("Two-factor authentication turned off", user.email, "Two-factor authentication was turned OFF for the portal account.");
  return { ok: true, message: "Two-factor authentication is off" };
}
