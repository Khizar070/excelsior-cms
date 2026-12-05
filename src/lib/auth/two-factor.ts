import { createHash, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { db } from "@/lib/db";
import { open, seal } from "./secret-box";

// TOTP (RFC 6238: SHA-1, 6 digits, 30 s) for authenticator apps, plus single-use recovery codes.
// Setup screens come later (Settings); login already asks for a code once 2FA is enabled.

const ISSUER = "Excelsior Cars London";
const PERIOD = 30;
const RECOVERY_CODE_COUNT = 10;

function totpFor(secretBase32: string, label = "admin") {
  return new TOTP({ issuer: ISSUER, label, algorithm: "SHA1", digits: 6, period: PERIOD, secret: Secret.fromBase32(secretBase32) });
}

/** New random secret (160 bits) and its otpauth:// URI for the QR code. Nothing is saved yet. */
export function createTotpSecret(label: string) {
  const secret = new Secret({ size: 20 });
  return { secretBase32: secret.base32, uri: totpFor(secret.base32, label).toString() };
}

/**
 * Check a 6-digit code against a secret, allowing one step of clock drift and refusing any step
 * at or before `lastStep` (replay). Returns the matched step, or null.
 */
export function matchTotp(secretBase32: string, code: string, lastStep: number | null, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const totp = totpFor(secretBase32);
  const delta = totp.validate({ token: code, timestamp: now, window: 1, afterCounter: lastStep ?? undefined });
  if (delta === null) return null;
  const step = totp.counter({ timestamp: now }) + delta;
  return lastStep !== null && step <= lastStep ? null : step;
}

// ───────────────────────── Recovery codes ─────────────────────────

/** Normalise "abcd-efgh-ij" style input: lower-case, no spaces or dashes. */
export function normaliseRecoveryCode(code: string) {
  return code.toLowerCase().replace(/[\s-]/g, "");
}

export function hashRecoveryCode(code: string) {
  return createHash("sha256").update(normaliseRecoveryCode(code)).digest("hex");
}

/** 10 codes like "k7m2-9qpx-4hd8" (60 bits each). High entropy, so a fast hash is enough. */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(12);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  });
}

// ───────────────────────── Persistence ─────────────────────────

/**
 * Turn on 2FA after the user proves the app works by entering a code. Replaces any existing
 * recovery codes and returns the new ones (show them once; only hashes are stored).
 */
export async function enableTwoFactor(userId: string, secretBase32: string, code: string): Promise<string[] | null> {
  const step = matchTotp(secretBase32, code, null);
  if (step === null) return null;
  const codes = generateRecoveryCodes();
  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { totpSecretEnc: seal(secretBase32), totpEnabledAt: new Date(), totpLastStep: step },
    }),
    db.recoveryCode.deleteMany({ where: { userId } }),
    db.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })) }),
  ]);
  return codes;
}

export async function disableTwoFactor(userId: string) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null } }),
    db.recoveryCode.deleteMany({ where: { userId } }),
  ]);
}

/**
 * Second factor at login: a 6-digit TOTP code or an unused recovery code.
 * Records the used step / marks the recovery code used, so neither can be reused.
 */
export async function verifySecondFactor(
  user: { id: string; totpSecretEnc: string | null; totpLastStep: number | null },
  input: string,
): Promise<boolean> {
  const code = input.trim();
  if (/^\d{6}$/.test(code)) {
    if (!user.totpSecretEnc) return false;
    let secret: string;
    try {
      secret = open(user.totpSecretEnc);
    } catch {
      return false; // AUTH_SECRET rotated: use a recovery code
    }
    const step = matchTotp(secret, code, user.totpLastStep);
    if (step === null) return false;
    // Conditional update so two concurrent logins cannot both use the same step.
    const { count } = await db.user.updateMany({
      where: { id: user.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step },
    });
    return count === 1;
  }

  const { count } = await db.recoveryCode.updateMany({
    where: { userId: user.id, codeHash: hashRecoveryCode(code), usedAt: null },
    data: { usedAt: new Date() },
  });
  return count === 1;
}
