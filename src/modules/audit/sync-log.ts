import { db } from "@/lib/db";
import type { SyncIssue } from "./sync-runs";

// Read side of the Sync log screen (08-screens.md section 9). Runs and API calls hold refs,
// dates, counts and error categories only, never passenger data.

export const SYNC_LOG_PAGE_SIZE = 50;

export function parsePage(value: unknown): number {
  const n = Number(typeof value === "string" ? value : 1);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}

export async function listRuns(page: number) {
  const [rows, total] = await Promise.all([
    db.syncRun.findMany({
      orderBy: { startedAt: "desc" },
      skip: (page - 1) * SYNC_LOG_PAGE_SIZE,
      take: SYNC_LOG_PAGE_SIZE,
      select: {
        id: true,
        kind: true,
        startedAt: true,
        finishedAt: true,
        windowFrom: true,
        windowTo: true,
        pages: true,
        bookingsSeen: true,
        bookingsChanged: true,
        status: true,
        errorsJson: true,
        warningsJson: true,
      },
    }),
    db.syncRun.count(),
  ]);
  return {
    total,
    rows: rows.map(({ errorsJson, warningsJson, ...r }) => ({
      ...r,
      errorCount: Array.isArray(errorsJson) ? errorsJson.length : 0,
      warningCount: Array.isArray(warningsJson) ? warningsJson.length : 0,
    })),
  };
}

export type RunRow = Awaited<ReturnType<typeof listRuns>>["rows"][number];

export async function getRun(id: string) {
  const run = await db.syncRun.findUnique({ where: { id } });
  if (!run) return null;
  const asArray = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    ...run,
    errors: asArray(run.errorsJson) as SyncIssue[],
    warnings: asArray(run.warningsJson).filter((w): w is string => typeof w === "string"),
    changedRefs: asArray(run.changedRefsJson).filter((r): r is string => typeof r === "string"),
  };
}

export type RunDetail = NonNullable<Awaited<ReturnType<typeof getRun>>>;

export async function listApiCalls(page: number, errorsOnly: boolean) {
  const where = errorsOnly
    ? { OR: [{ errorCategory: { not: null } }, { httpStatus: null }, { httpStatus: { gte: 400 } }] }
    : {};
  const [rows, total] = await Promise.all([
    db.apiCall.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * SYNC_LOG_PAGE_SIZE,
      take: SYNC_LOG_PAGE_SIZE,
    }),
    db.apiCall.count({ where }),
  ]);
  return { rows, total };
}

export type ApiCallRow = Awaited<ReturnType<typeof listApiCalls>>["rows"][number];
