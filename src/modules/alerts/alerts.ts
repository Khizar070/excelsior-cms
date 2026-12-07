import { db } from "@/lib/db";
import { formatSystem, formatTravel } from "@/lib/format";
import { sendAlert } from "@/lib/mail";
import { getSetting, setSetting, SettingKey } from "@/lib/settings";
import { wallClock } from "@/lib/time";
import type { SyncIssue } from "@/modules/audit/sync-runs";
import { travelsWithin } from "@/modules/bookings/pending";
import {
  AUTH_401_THRESHOLD,
  AUTH_401_WINDOW_MS,
  decideAlert,
  isSyncStale,
  parseAlertState,
  type AlertKind,
  type AlertState,
  type Condition,
} from "./rules";

// Email alerts (06-security.md, Audit and monitoring): sync failure, no successful sync in
// 3 hours, repeated 401s from HolidayTaxis, pending bookings travelling within 24 hours.
// Checked after every job run and after "Sync now". Emails carry refs and counts only, never
// passenger names, phones or addresses.

const PENDING = ["PCON", "PAMM", "PCAN"] as const;

function appLink(path: string) {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  return base ? `${base}${path}` : path;
}

function issueLine(i: SyncIssue) {
  return `- ${i.ref ? `${i.ref} ` : ""}[${i.stage}/${i.category}] ${i.message}`;
}

interface Check {
  kind: AlertKind;
  cond: Condition;
  subject: string;
  text: () => string;
}

async function buildChecks(now: Date): Promise<Check[]> {
  const [lastRun, lastSuccess, count401, pending] = await Promise.all([
    db.syncRun.findFirst({ where: { status: { not: "running" } }, orderBy: { startedAt: "desc" } }),
    db.syncRun.findFirst({
      where: { status: "success", kind: { not: "reconcile" } },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true, finishedAt: true },
    }),
    db.apiCall.count({ where: { httpStatus: 401, createdAt: { gte: new Date(now.getTime() - AUTH_401_WINDOW_MS) } } }),
    db.booking.findMany({
      where: { status: { in: [...PENDING] } },
      select: { partnerRef: true, status: true, firstPickupAt: true },
      orderBy: { firstPickupAt: "asc" },
    }),
  ]);

  const lastSuccessAt = lastSuccess ? (lastSuccess.finishedAt ?? lastSuccess.startedAt) : null;
  const nowLocal = wallClock(now, "Europe/London");
  const urgent = pending.filter((p) => travelsWithin(p.firstPickupAt, nowLocal));

  return [
    {
      kind: "sync_failed",
      cond: { active: lastRun?.status === "failed", keys: ["failed"] },
      subject: "HolidayTaxis sync failed",
      text: () => {
        const errors = (Array.isArray(lastRun?.errorsJson) ? lastRun.errorsJson : []) as unknown as SyncIssue[];
        return [
          `The latest ${lastRun?.kind.replace("_", " ")} run failed.`,
          `Started: ${formatSystem(lastRun?.startedAt)} (UK time)`,
          "",
          "Errors:",
          ...(errors.length ? errors.slice(0, 10).map(issueLine) : ["- none recorded"]),
          "",
          `Run detail: ${appLink(`/sync/${lastRun?.id}`)}`,
          "Bookings are not being updated until a run succeeds. You will get this email again every 6 hours while it continues.",
        ].join("\n");
      },
    },
    {
      kind: "sync_stale",
      cond: { active: isSyncStale(lastSuccessAt, !!lastRun, now), keys: ["stale"] },
      subject: "No successful HolidayTaxis sync in 3 hours",
      text: () =>
        [
          lastSuccessAt
            ? `The last successful sync finished ${formatSystem(lastSuccessAt)} (UK time).`
            : "There has never been a successful sync.",
          "New bookings, amendments and cancellations may be missing from the portal.",
          "Check that the hourly cron job is running and look at the Sync log:",
          appLink("/sync"),
        ].join("\n"),
    },
    {
      kind: "auth_401",
      cond: { active: count401 >= AUTH_401_THRESHOLD, keys: ["401"] },
      subject: "HolidayTaxis is refusing our API key (repeated 401)",
      text: () =>
        [
          `HolidayTaxis answered 401 Unauthorised ${count401} times in the last 3 hours.`,
          "Possible causes: the API key expired or was revoked, or the server's outbound IP is not on their allowed list.",
          "Check the API calls tab of the Sync log, then contact HolidayTaxis if the key or IP changed:",
          appLink("/sync?tab=calls"),
        ].join("\n"),
    },
    {
      kind: "pending_24h",
      cond: { active: urgent.length > 0, keys: urgent.map((p) => p.partnerRef) },
      subject: `${urgent.length} pending booking(s) travel within 24 hours`,
      text: () =>
        [
          "These bookings are waiting for acceptance and travel within 24 hours:",
          ...urgent.slice(0, 50).map((p) => `- ${p.partnerRef} ${p.status}, pickup ${formatTravel(p.firstPickupAt)}`),
          ...(urgent.length > 50 ? [`...and ${urgent.length - 50} more`] : []),
          "",
          `Accept them in the portal: ${appLink("/pending")}`,
        ].join("\n"),
    },
  ];
}

export interface AlertCheckResult {
  sent: AlertKind[];
  active: AlertKind[];
}

/**
 * Evaluate every alert and email the ones that are due. Never throws: alerting must not break a
 * job. State (what was sent when) lives in the `alert_state` setting.
 */
export async function checkAlerts(now = new Date()): Promise<AlertCheckResult> {
  const result: AlertCheckResult = { sent: [], active: [] };
  try {
    const state: AlertState = parseAlertState(await getSetting(SettingKey.alertState));
    const next: AlertState = {};
    for (const check of await buildChecks(now)) {
      if (check.cond.active) result.active.push(check.kind);
      const { send, next: record } = decideAlert(state[check.kind], check.cond, now);
      let keep = record;
      if (send) {
        const ok = await sendAlert({ subject: check.subject, text: check.text() });
        if (ok) result.sent.push(check.kind);
        else keep = state[check.kind]; // not sent (no SMTP): try again next time
      }
      if (keep) next[check.kind] = keep;
    }
    await setSetting(SettingKey.alertState, JSON.stringify(next));
  } catch (err) {
    console.error("[alerts] check failed:", err instanceof Error ? err.name : "unknown error");
  }
  return result;
}
