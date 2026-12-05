import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

// A DB lock row (in `settings`) so two job runs never overlap, even across processes.
// The holder refreshes the expiry while it works; a crashed holder's lock expires and can be taken over.

interface LockValue {
  token: string;
  expiresAt: string; // ISO
  job: string;
}

export interface JobLock {
  key: string;
  token: string;
  /** Push the expiry forward. Throws if the lock was lost. */
  refresh(): Promise<void>;
  release(): Promise<void>;
}

const DEFAULT_TTL_MS = 15 * 60 * 1000;

function encode(v: LockValue) {
  return JSON.stringify(v);
}

function decode(raw: string): LockValue | null {
  try {
    const v = JSON.parse(raw) as LockValue;
    return typeof v.token === "string" && typeof v.expiresAt === "string" ? v : null;
  } catch {
    return null;
  }
}

/** Try to take the lock. Returns null if another live run holds it. */
export async function acquireLock(key: string, job: string, ttlMs = DEFAULT_TTL_MS): Promise<JobLock | null> {
  const token = randomUUID();
  const value = () => encode({ token, job, expiresAt: new Date(Date.now() + ttlMs).toISOString() });

  // Fast path: no lock row yet. The primary key makes concurrent creates fail for all but one.
  try {
    await db.setting.create({ data: { key, value: value() } });
    return makeLock(key, token, value);
  } catch {
    // Row exists (or a concurrent create won); fall through.
  }

  const current = await db.setting.findUnique({ where: { key } });
  if (!current) return null; // released in between; let the caller retry next time
  const held = decode(current.value);
  if (held && new Date(held.expiresAt).getTime() > Date.now()) return null;

  // Expired or unreadable: compare-and-swap on the exact old value so only one taker wins.
  const { count } = await db.setting.updateMany({
    where: { key, value: current.value },
    data: { value: value() },
  });
  return count === 1 ? makeLock(key, token, value) : null;
}

function makeLock(key: string, token: string, value: () => string): JobLock {
  const mine = async () => {
    const row = await db.setting.findUnique({ where: { key } });
    return row && decode(row.value)?.token === token ? row : null;
  };
  return {
    key,
    token,
    async refresh() {
      const row = await mine();
      if (!row) throw new Error("Job lock lost");
      await db.setting.updateMany({ where: { key, value: row.value }, data: { value: value() } });
    },
    async release() {
      const row = await mine();
      if (row) await db.setting.deleteMany({ where: { key, value: row.value } });
    },
  };
}
