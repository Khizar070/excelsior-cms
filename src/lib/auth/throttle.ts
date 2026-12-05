import { createHash } from "node:crypto";
import { db } from "@/lib/db";

// Login rate limit and lockout, stored in login_attempts so it works across processes.
// - Per email: 5 failures within 15 minutes (since the last success) locks that email for 15 minutes.
// - Per IP: 20 failures within 15 minutes blocks that IP for 15 minutes.
// Unknown emails are counted the same way, so the lockout does not reveal which accounts exist.
// Keys are hashed: no email address or IP is stored.

export const WINDOW_MS = 15 * 60 * 1000;
export const MAX_EMAIL_FAILURES = 5;
export const MAX_IP_FAILURES = 20;

const keyHash = (key: string) => createHash("sha256").update(key).digest("hex");
export const emailKey = (email: string) => keyHash(`email:${email.trim().toLowerCase()}`);
export const ipKey = (ip: string) => keyHash(`ip:${ip}`);

async function failuresSinceLastSuccess(hash: string, since: Date): Promise<number> {
  const lastSuccess = await db.loginAttempt.findFirst({
    where: { keyHash: hash, success: true, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  return db.loginAttempt.count({
    where: { keyHash: hash, success: false, createdAt: { gte: lastSuccess?.createdAt ?? since } },
  });
}

export async function isThrottled(email: string, ip: string | null, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - WINDOW_MS);
  if ((await failuresSinceLastSuccess(emailKey(email), since)) >= MAX_EMAIL_FAILURES) return true;
  if (ip) {
    const ipFailures = await db.loginAttempt.count({
      where: { keyHash: ipKey(ip), success: false, createdAt: { gte: since } },
    });
    if (ipFailures >= MAX_IP_FAILURES) return true;
  }
  return false;
}

export async function recordAttempt(email: string, ip: string | null, success: boolean): Promise<void> {
  const rows = [{ keyHash: emailKey(email), success }];
  if (ip) rows.push({ keyHash: ipKey(ip), success });
  await db.loginAttempt.createMany({ data: rows });
  // Housekeeping: nothing older than a day is needed.
  if (Math.random() < 0.05) {
    await db.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 24 * 3600 * 1000) } } });
  }
}

/** Client IP from the proxy headers set by the host (first x-forwarded-for entry). */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
}
