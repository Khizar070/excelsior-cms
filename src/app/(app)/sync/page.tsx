import { AlertTriangle, RefreshCw, Webhook } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SyncNowButton } from "@/components/shell/sync-now-button";
import { Pager } from "@/components/sync/pager";
import { formatDuration, isFailedCall, RUN_KIND_LABEL, RunStatusBadge } from "@/components/sync/run-status";
import { SyncTabs, type SyncTab } from "@/components/sync/sync-tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { formatSystem, formatTravel } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  listApiCalls,
  listRuns,
  parsePage,
  SYNC_LOG_PAGE_SIZE,
  type ApiCallRow,
  type RunRow,
} from "@/modules/audit/sync-log";

export const metadata: Metadata = { title: "Sync log · Excelsior" };

type SP = PageProps<"/sync">["searchParams"];

export default function SyncLogPage({ searchParams }: PageProps<"/sync">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Sync log</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Suspense fallback={<Skeleton className="h-11 w-full rounded-lg sm:w-64" />}>
          <TabsSlot searchParams={searchParams} />
        </Suspense>
        <SyncNowButton className="w-full sm:w-auto lg:min-h-9" label="Run sync now" />
      </div>
      <Suspense fallback={<LogSkeleton />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function tabOf(sp: Awaited<SP>): SyncTab {
  return sp.tab === "calls" ? "calls" : "runs";
}

async function TabsSlot({ searchParams }: { searchParams: SP }) {
  return <SyncTabs value={tabOf(await searchParams)} />;
}

async function Log({ searchParams }: { searchParams: SP }) {
  await requireUser();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  if (tabOf(sp) === "calls") {
    const errorsOnly = sp.errors === "1";
    const { rows, total } = await listApiCalls(page, errorsOnly);
    return <ApiCalls rows={rows} total={total} page={page} errorsOnly={errorsOnly} />;
  }
  const { rows, total } = await listRuns(page);
  return <Runs rows={rows} total={total} page={page} />;
}

const pageCount = (total: number) => Math.max(1, Math.ceil(total / SYNC_LOG_PAGE_SIZE));

function Empty({ icon: Icon, text }: { icon: typeof RefreshCw; text: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <Icon className="size-6" aria-hidden />
        </span>
        <p className="max-w-md text-muted-foreground">{text}</p>
      </CardContent>
    </Card>
  );
}

// ───────────────────────── Runs ─────────────────────────

/** Last-action windows are UTC instants (shown in UK time); reconciliation windows are UK local travel times. */
function windowLabel(r: Pick<RunRow, "kind" | "windowFrom" | "windowTo">) {
  const fmt = r.kind === "reconcile" ? formatTravel : formatSystem;
  return `${fmt(r.windowFrom)} to ${fmt(r.windowTo)}`;
}

function issuesLabel(r: RunRow) {
  const parts = [];
  if (r.errorCount) parts.push(`${r.errorCount} error${r.errorCount === 1 ? "" : "s"}`);
  if (r.warningCount) parts.push(`${r.warningCount} warning${r.warningCount === 1 ? "" : "s"}`);
  return parts.join(", ");
}

function Runs({ rows, total, page }: { rows: RunRow[]; total: number; page: number }) {
  if (total === 0) {
    return <Empty icon={RefreshCw} text="No sync runs yet. The hourly job records each run here; use Run sync now to start one." />;
  }
  const href = (p: number) => (p === 1 ? "/sync" : `/sync?page=${p}`);
  return (
    <div className="flex flex-col gap-3">
      {/* Cards below md */}
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link
              href={`/sync/${r.id}`}
              className={cn(
                "block rounded-xl border bg-card p-4 text-card-foreground shadow-xs hover:bg-muted/50",
                r.status === "failed" && "border-destructive/60 bg-destructive/5",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{RUN_KIND_LABEL[r.kind]}</span>
                <RunStatusBadge status={r.status} />
              </div>
              <p className="mt-1 text-sm">
                {formatSystem(r.startedAt)} · {formatDuration(r.startedAt, r.finishedAt)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                {r.bookingsSeen} seen · {r.bookingsChanged} changed · {r.pages} page{r.pages === 1 ? "" : "s"}
              </p>
              {issuesLabel(r) ? (
                <p className={cn("mt-1 text-sm", r.errorCount ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {issuesLabel(r)}
                </p>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>

      {/* Table from md */}
      <Card className="hidden py-0 md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Started (UK)</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead className="hidden xl:table-cell">Window</TableHead>
              <TableHead className="text-right">Pages</TableHead>
              <TableHead className="text-right">Seen</TableHead>
              <TableHead className="text-right">Changed</TableHead>
              <TableHead>Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} className={cn(r.status === "failed" && "bg-destructive/5 hover:bg-destructive/10")}>
                <TableCell>
                  <Link href={`/sync/${r.id}`} className="font-medium whitespace-nowrap text-link hover:underline">
                    {formatSystem(r.startedAt)}
                  </Link>
                </TableCell>
                <TableCell>{RUN_KIND_LABEL[r.kind]}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">{formatDuration(r.startedAt, r.finishedAt)}</TableCell>
                <TableCell className="hidden text-sm text-muted-foreground xl:table-cell">{windowLabel(r)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.pages}</TableCell>
                <TableCell className="text-right tabular-nums">{r.bookingsSeen}</TableCell>
                <TableCell className="text-right tabular-nums">{r.bookingsChanged}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <RunStatusBadge status={r.status} />
                    {issuesLabel(r) ? <span className="text-sm text-muted-foreground">{issuesLabel(r)}</span> : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Pager page={page} pageCount={pageCount(total)} href={href} />
    </div>
  );
}

// ───────────────────────── API calls ─────────────────────────

function ApiCalls({ rows, total, page, errorsOnly }: { rows: ApiCallRow[]; total: number; page: number; errorsOnly: boolean }) {
  const base = errorsOnly ? "/sync?tab=calls&errors=1" : "/sync?tab=calls";
  const href = (p: number) => (p === 1 ? base : `${base}&page=${p}`);
  const statusText = (c: ApiCallRow) => (c.httpStatus === null ? "No answer" : String(c.httpStatus));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Every request to HolidayTaxis: method, path, status and time. No request or response content is stored.
        </p>
        <Link
          href={errorsOnly ? "/sync?tab=calls" : "/sync?tab=calls&errors=1"}
          className="inline-flex min-h-11 items-center text-sm font-medium text-link hover:underline md:min-h-9"
        >
          {errorsOnly ? "Show all calls" : "Show errors only"}
        </Link>
      </div>

      {total === 0 ? (
        <Empty icon={errorsOnly ? AlertTriangle : Webhook} text={errorsOnly ? "No failed calls." : "No API calls recorded yet."} />
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((c) => (
              <li key={c.id} className="rounded-xl border bg-card p-3 text-card-foreground">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="font-mono">
                    {c.method}
                  </Badge>
                  <span className={cn("font-mono text-sm tabular-nums", isFailedCall(c.httpStatus, c.errorCategory) && "text-destructive")}>
                    {statusText(c)} · {c.durationMs} ms
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs break-all">{c.path}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatSystem(c.createdAt)}
                  {c.errorCategory ? ` · ${c.errorCategory}` : ""}
                </p>
              </li>
            ))}
          </ul>

          <Card className="hidden py-0 md:block">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-36">Time (UK)</TableHead>
                  <TableHead className="w-20">Method</TableHead>
                  <TableHead>Path</TableHead>
                  <TableHead className="w-24">Status</TableHead>
                  <TableHead className="w-24 text-right">Duration</TableHead>
                  <TableHead className="hidden w-36 lg:table-cell">Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => {
                  const failed = isFailedCall(c.httpStatus, c.errorCategory);
                  return (
                    <TableRow key={c.id} className={cn(failed && "bg-destructive/5 hover:bg-destructive/10")}>
                      <TableCell className="text-sm whitespace-nowrap">{formatSystem(c.createdAt)}</TableCell>
                      <TableCell className="font-mono text-sm">{c.method}</TableCell>
                      <TableCell className="font-mono text-xs break-all whitespace-normal">{c.path}</TableCell>
                      <TableCell className={cn("font-mono text-sm", failed && "text-destructive")}>{statusText(c)}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{c.durationMs} ms</TableCell>
                      <TableCell className="hidden text-sm lg:table-cell">{c.errorCategory ?? ""}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
          <Pager page={page} pageCount={pageCount(total)} href={href} />
        </>
      )}
    </div>
  );
}

function LogSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading sync log">
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl md:h-12" />
      ))}
    </div>
  );
}
