import { cache } from "react";
import { db } from "@/lib/db";
import type { SyncRunKind, SyncRunStatus } from "@/generated/prisma/client";

/** One problem in a run. Message text must not contain personal data (refs are fine). */
export interface SyncIssue {
  ref?: string;
  stage: "search" | "booking" | "notes" | "save" | "run";
  category: string;
  message: string;
}

export interface SyncRunResult {
  status: Exclude<SyncRunStatus, "running">;
  pages: number;
  bookingsSeen: number;
  bookingsChanged: number;
  /** Refs saved as new or changed (capped by the caller). */
  changedRefs?: string[];
  errors: SyncIssue[];
  warnings: string[];
}

export async function startSyncRun(kind: SyncRunKind, windowFrom: Date, windowTo: Date) {
  return db.syncRun.create({ data: { kind, windowFrom, windowTo, status: "running" } });
}

export async function finishSyncRun(id: string, r: SyncRunResult) {
  return db.syncRun.update({
    where: { id },
    data: {
      finishedAt: new Date(),
      status: r.status,
      pages: r.pages,
      bookingsSeen: r.bookingsSeen,
      bookingsChanged: r.bookingsChanged,
      errorsJson: r.errors.length ? (r.errors as unknown as object[]) : undefined,
      warningsJson: r.warnings.length ? r.warnings : undefined,
      changedRefsJson: r.changedRefs?.length ? r.changedRefs : undefined,
    },
  });
}

export interface SyncHealth {
  /** finished_at of the latest successful run (UTC), or null if none yet */
  lastSuccessAt: Date | null;
  lastStatus: "running" | "success" | "partial" | "failed" | null;
  lastRunAt: Date | null;
}

/** Latest run and latest successful run, for the top bar chip. Deduplicated per request. */
export const getSyncHealth = cache(async (): Promise<SyncHealth> => {
  const [last, lastSuccess] = await Promise.all([
    db.syncRun.findFirst({ orderBy: { startedAt: "desc" }, select: { status: true, startedAt: true, finishedAt: true } }),
    db.syncRun.findFirst({
      // Reconciliation searches by travel date, so only last-action runs count as "synced".
      where: { status: "success", kind: { not: "reconcile" } },
      orderBy: { startedAt: "desc" },
      select: { finishedAt: true, startedAt: true },
    }),
  ]);
  return {
    lastSuccessAt: lastSuccess ? (lastSuccess.finishedAt ?? lastSuccess.startedAt) : null,
    lastStatus: last?.status ?? null,
    lastRunAt: last ? (last.finishedAt ?? last.startedAt) : null,
  };
});
