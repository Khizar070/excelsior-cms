// Last-action sync and initial load (docs/05-sync-and-jobs.md).
//
// Hourly: search last-action from (last successful run - SYNC_OVERLAP_HOURS) to now, follow `more`,
// GET each booking whose last action is newer than ours, compare the raw hash, save changes.
// Initial load: same, from HTX_CONTRACT_START in monthly windows.
// A DB lock row stops overlapping runs. Every run writes a sync_runs row.
// Acknowledgement is never done here: pending bookings wait for an admin.

import { acquireLock, type JobLock } from "@/lib/job-lock";
import { getDateSetting, setSetting, SettingKey } from "@/lib/settings";
import { formatNaiveUtc } from "@/lib/time";
import { finishSyncRun, startSyncRun, type SyncIssue, type SyncRunResult } from "@/modules/audit/sync-runs";
import { ensurePartner, getStoredState, saveBooking } from "@/modules/bookings/repo";
import { createHtxClient, errorCategory, isMockMode, type HtxClient } from "./client";
import { HtxValidationError, mapBookingResponse, mapNotesResponse, parseSearchResponse } from "./mapper";

export const PARTNER_CODE = "holidaytaxis";
const PARTNER_NAME = "HolidayTaxis";

/** Safety stop for paging (50 per page). Also ends the loop if `more` never advances. */
const MAX_PAGES_PER_WINDOW = 400;
const HEARTBEAT_MS = 60_000;
const DEFAULT_OVERLAP_HOURS = 2;
/** First hourly run with no previous success looks back this far. */
const FIRST_RUN_LOOKBACK_HOURS = 24;

export type JobKind = "sync" | "initial-load";

export interface Window {
  from: Date;
  to: Date;
}

export type SyncOutcome =
  | { status: "locked" }
  | ({ status: SyncRunResult["status"]; runId: string; windowFrom: Date; windowTo: Date } & Omit<
      SyncRunResult,
      "status"
    >);

/** Thrown to stop the whole run (bad credentials, search failure). */
class AbortRun extends Error {
  constructor(readonly issue: SyncIssue) {
    super(issue.message);
  }
}

// ───────────────────────── Windows ─────────────────────────

export function overlapHours(): number {
  const n = Number(process.env.SYNC_OVERLAP_HOURS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_OVERLAP_HOURS;
}

/** Hourly window: from last success minus overlap (or 24 h back on the first run) to now. */
export function hourlyWindow(lastSuccess: Date | null, now: Date, overlap = overlapHours()): Window {
  const from = lastSuccess
    ? new Date(lastSuccess.getTime() - overlap * 3_600_000)
    : new Date(now.getTime() - FIRST_RUN_LOOKBACK_HOURS * 3_600_000);
  return { from, to: now };
}

/**
 * Calendar-month windows from `start` to `end`. Each window ends one second before the next
 * starts (the API's until is inclusive, as in its own example `.../until/2026-01-31T23:59:59`).
 */
export function monthlyWindows(start: Date, end: Date): Window[] {
  const windows: Window[] = [];
  let from = start;
  while (from < end) {
    const nextMonth = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const to = nextMonth < end ? new Date(nextMonth.getTime() - 1000) : end;
    windows.push({ from, to });
    from = nextMonth;
  }
  return windows;
}

/** HTX_CONTRACT_START as a UTC date. Throws if missing or malformed. */
export function contractStart(value = process.env.HTX_CONTRACT_START): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("HTX_CONTRACT_START must be set as YYYY-MM-DD");
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error("HTX_CONTRACT_START is not a valid date");
  return d;
}

// ───────────────────────── Run context ─────────────────────────

interface Ctx {
  client: HtxClient;
  partnerId: string;
  lock: JobLock;
  lastHeartbeat: number;
  processed: Set<string>;
  pages: number;
  seen: number;
  changed: number;
  errors: SyncIssue[];
  warnings: Set<string>;
}

async function heartbeat(ctx: Ctx) {
  if (Date.now() - ctx.lastHeartbeat < HEARTBEAT_MS) return;
  await ctx.lock.refresh();
  ctx.lastHeartbeat = Date.now();
}

function addWarnings(ctx: Ctx, warnings: string[]) {
  for (const w of warnings) if (ctx.warnings.size < 100) ctx.warnings.add(w.slice(0, 300));
}

/** Short, personal-data-free description of an unexpected error. */
function describe(err: unknown): { category: string; message: string } {
  if (err instanceof HtxValidationError) return { category: "validation", message: err.issues.slice(0, 10).join("; ") };
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return { category: typeof code === "string" ? code : err.name, message: err.name };
  }
  return { category: "unknown", message: "Unknown error" };
}

// ───────────────────────── Steps ─────────────────────────

async function syncWindow(ctx: Ctx, w: Window) {
  const dateFrom = formatNaiveUtc(w.from);
  const dateTo = formatNaiveUtc(w.to);

  for (let page = 1; page <= MAX_PAGES_PER_WINDOW; ) {
    await heartbeat(ctx);
    const { data, response } = await ctx.client.GET(
      "/bookings/search/since/{dateFrom}/until/{dateTo}/page/{pageNumber}",
      { params: { path: { dateFrom, dateTo, pageNumber: page } } },
    );
    ctx.pages++;

    if (!response.ok) {
      const category = await errorCategory(response);
      throw new AbortRun({
        stage: "search",
        category: category ?? `http_${response.status}`,
        message: `Search ${dateFrom}..${dateTo} page ${page} returned HTTP ${response.status}`,
      });
    }
    if (response.status === 204) return;

    const result = parseSearchResponse(data);
    addWarnings(ctx, result.warnings);
    for (const bad of result.invalid) {
      ctx.errors.push({
        ref: bad.ref ?? undefined,
        stage: "search",
        category: "validation",
        message: `Summary ${bad.index} on page ${page}: ${bad.issues.slice(0, 5).join("; ")}`,
      });
    }

    for (const s of result.summaries) {
      ctx.seen++;
      if (ctx.processed.has(s.ref)) continue;
      ctx.processed.add(s.ref);

      const stored = await getStoredState(ctx.partnerId, s.ref);
      const notNewer =
        stored?.lastActionUtc && s.lastActionUtc && s.lastActionUtc.getTime() <= stored.lastActionUtc.getTime();
      if (notNewer) continue;

      await syncBooking(ctx, s.ref, s.lastActionUtc);
      await heartbeat(ctx);
    }

    if (result.nextPage === null || result.nextPage <= page) return;
    page = result.nextPage;
  }
  ctx.warnings.add(`Stopped after ${MAX_PAGES_PER_WINDOW} pages for ${dateFrom}..${dateTo}`);
}

async function syncBooking(ctx: Ctx, requestedRef: string, lastActionUtc: Date | null) {
  try {
    const { data, response } = await ctx.client.GET("/bookings/{bookingRef}", {
      params: { path: { bookingRef: requestedRef } },
    });
    if (!response.ok) {
      const category = (await errorCategory(response)) ?? `http_${response.status}`;
      const issue: SyncIssue = {
        ref: requestedRef,
        stage: "booking",
        category,
        message: `GET booking returned HTTP ${response.status}`,
      };
      if (response.status === 401) throw new AbortRun(issue);
      ctx.errors.push(issue);
      return;
    }

    const { booking, warnings } = mapBookingResponse(data);
    addWarnings(ctx, warnings);

    if (booking.ref !== requestedRef) {
      if (!isMockMode()) {
        ctx.errors.push({
          ref: requestedRef,
          stage: "booking",
          category: "ref_mismatch",
          message: `Requested ${requestedRef} but received ${booking.ref}; not saved`,
        });
        return;
      }
      // The Prism mock returns the same example booking for every ref.
      ctx.warnings.add(`Mock returned ${booking.ref} for ${requestedRef}; saved under ${booking.ref}`);
    }

    const stored = await getStoredState(ctx.partnerId, booking.ref);
    let notes;
    if (stored?.rawHash !== booking.rawHash) {
      const n = await ctx.client.GET("/bookings/notes/{bookingRef}", {
        params: { path: { bookingRef: booking.ref } },
      });
      if (n.response.ok) {
        const mapped = mapNotesResponse(n.data);
        notes = mapped.notes;
        addWarnings(ctx, mapped.warnings);
        if (mapped.invalid) ctx.warnings.add(`${mapped.invalid} note(s) skipped as invalid for ${booking.ref}`);
      } else {
        ctx.warnings.add(`Notes not refreshed for ${booking.ref} (HTTP ${n.response.status})`);
      }
    }

    const outcome = await saveBooking(ctx.partnerId, booking, { lastActionUtc, notes });
    if (outcome !== "unchanged") ctx.changed++;
  } catch (err) {
    if (err instanceof AbortRun) throw err;
    ctx.errors.push({ ref: requestedRef, stage: "save", ...describe(err) });
  }
}

// ───────────────────────── Jobs ─────────────────────────

async function runJob(
  kind: JobKind,
  windows: Window[],
  span: Window,
  client: HtxClient,
): Promise<SyncOutcome> {
  const lock = await acquireLock(SettingKey.syncLock, kind);
  if (!lock) return { status: "locked" };

  try {
    const partner = await ensurePartner(PARTNER_CODE, PARTNER_NAME);
    const run = await startSyncRun(span.from, span.to);
    const ctx: Ctx = {
      client,
      partnerId: partner.id,
      lock,
      lastHeartbeat: Date.now(),
      processed: new Set(),
      pages: 0,
      seen: 0,
      changed: 0,
      errors: [],
      warnings: new Set(),
    };

    let aborted = false;
    try {
      for (const w of windows) await syncWindow(ctx, w);
    } catch (err) {
      aborted = true;
      ctx.errors.push(err instanceof AbortRun ? err.issue : { stage: "run", ...describe(err) });
    }

    const result: SyncRunResult = {
      status: aborted ? "failed" : ctx.errors.length ? "partial" : "success",
      pages: ctx.pages,
      bookingsSeen: ctx.seen,
      bookingsChanged: ctx.changed,
      errors: ctx.errors.slice(0, 200),
      warnings: [...ctx.warnings],
    };
    await finishSyncRun(run.id, result);

    // Only a clean run moves the window forward; otherwise the next run repeats it (upserts are idempotent).
    if (result.status === "success") await setSetting(SettingKey.lastSuccessfulSyncAt, span.to.toISOString());

    console.info(
      `[htx ${kind}] run ${run.id} ${result.status}: pages=${result.pages} seen=${result.bookingsSeen} changed=${result.bookingsChanged} errors=${result.errors.length}`,
    );
    return { ...result, runId: run.id, windowFrom: span.from, windowTo: span.to };
  } finally {
    await lock.release();
  }
}

export interface RunOptions {
  client?: HtxClient;
  now?: Date;
}

/** Hourly last-action sync. */
export async function runSync(opts: RunOptions = {}): Promise<SyncOutcome> {
  const now = opts.now ?? new Date();
  const last = await getDateSetting(SettingKey.lastSuccessfulSyncAt);
  const window = hourlyWindow(last, now);
  return runJob("sync", [window], window, opts.client ?? createHtxClient());
}

/** Initial load from HTX_CONTRACT_START to now in monthly windows. */
export async function runInitialLoad(opts: RunOptions = {}): Promise<SyncOutcome> {
  const now = opts.now ?? new Date();
  const start = contractStart();
  return runJob("initial-load", monthlyWindows(start, now), { from: start, to: now }, opts.client ?? createHtxClient());
}
