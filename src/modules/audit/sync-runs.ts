import { db } from "@/lib/db";
import type { SyncRunStatus } from "@/generated/prisma/client";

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
  errors: SyncIssue[];
  warnings: string[];
}

export async function startSyncRun(windowFrom: Date, windowTo: Date) {
  return db.syncRun.create({ data: { windowFrom, windowTo, status: "running" } });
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
    },
  });
}
