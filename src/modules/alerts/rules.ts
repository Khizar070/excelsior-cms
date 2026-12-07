// Pure alert rules (no DB), so they can be unit-tested. See docs/05-sync-and-jobs.md, Alerts.

export type AlertKind = "sync_failed" | "sync_stale" | "auth_401" | "pending_24h";

/** What was last sent for one alert kind. Absent when the condition is not active. */
export interface AlertRecord {
  /** ISO time the email was last sent */
  sentAt: string;
  /** Items the last email covered (refs for pending, run id for failures) */
  keys: string[];
}

export type AlertState = Partial<Record<AlertKind, AlertRecord>>;

/** An active alert is repeated at most this often while it stays active. */
export const ALERT_REPEAT_MS = 6 * 60 * 60 * 1000;
/** "No successful sync in 3 hours" (06-security.md). */
export const STALE_SYNC_MS = 3 * 60 * 60 * 1000;
/** Repeated 401s: this many in the look-back window. */
export const AUTH_401_THRESHOLD = 2;
export const AUTH_401_WINDOW_MS = 3 * 60 * 60 * 1000;

export interface Condition {
  active: boolean;
  keys: string[];
}

/**
 * Whether to email for one alert, and the record to keep. Sends when the condition becomes active,
 * when it covers something new (a new ref), or when the last email is older than the repeat
 * interval. An inactive condition clears its record, so the next occurrence alerts at once.
 */
export function decideAlert(
  prev: AlertRecord | undefined,
  cond: Condition,
  now: Date,
  repeatMs = ALERT_REPEAT_MS,
): { send: boolean; next: AlertRecord | undefined } {
  if (!cond.active) return { send: false, next: undefined };
  const hasNew = !prev || cond.keys.some((k) => !prev.keys.includes(k));
  const due = !prev || now.getTime() - new Date(prev.sentAt).getTime() >= repeatMs;
  if (hasNew || due) return { send: true, next: { sentAt: now.toISOString(), keys: cond.keys } };
  return { send: false, next: prev };
}

export function parseAlertState(raw: string | null): AlertState {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as AlertState) : {};
  } catch {
    return {};
  }
}

/** Stale when runs exist but the last success is older than 3 hours (or there never was one). */
export function isSyncStale(lastSuccessAt: Date | null, anyRun: boolean, now: Date): boolean {
  if (!anyRun) return false; // nothing set up yet
  return !lastSuccessAt || now.getTime() - lastSuccessAt.getTime() > STALE_SYNC_MS;
}
