import { AlertTriangle, ArrowRight, MessageCircleQuestion, RefreshCw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { JobList } from "@/components/bookings/job-list";
import { NoDriverBadge, StatusBadge } from "@/components/bookings/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HTX_VERSION, htxEnvironment } from "@/connectors/holidaytaxis/client";
import { requireUser } from "@/lib/auth/session";
import { formatSystem, formatTravel, formatTravelTime, formatUkLongDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDashboard, type DashboardData, type DaySummary } from "@/modules/dashboard/queries";

export const metadata: Metadata = { title: "Dashboard · Excelsior" };

// docs/08-screens.md section 2 and the approved prototype. Refreshes every 60 s.
export default function DashboardPage() {
  return (
    <>
      <AutoRefresh seconds={60} />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </>
  );
}

async function Dashboard() {
  await requireUser();
  const data = await getDashboard();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Dashboard</h1>
        <p className="text-sm text-muted-foreground lg:text-base">{formatUkLongDay(new Date())}, UK time</p>
      </div>

      {data.urgent > 0 ? <UrgentAlert count={data.urgent} /> : null}

      <NeedsAction data={data} />

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <TodayCard day={data.today} />
        <div className="flex flex-col gap-6">
          <TomorrowCard day={data.tomorrow} />
          <OpenQueries data={data} />
          <SyncHealth data={data} />
        </div>
      </div>
    </div>
  );
}

function UrgentAlert({ count }: { count: number }) {
  return (
    <Link
      href="/pending"
      className="flex min-h-11 items-center gap-3 rounded-xl bg-status-cancel-pending px-4 py-3 text-status-cancel-pending-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <AlertTriangle className="size-5 shrink-0" aria-hidden />
      <span className="font-semibold">
        {count} pending {count === 1 ? "booking travels" : "bookings travel"} within 24 hours
      </span>
      <span className="ml-auto hidden items-center gap-1 font-semibold underline-offset-4 sm:inline-flex">
        Review now <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

function NeedsAction({ data }: { data: DashboardData }) {
  const tiles = [
    { status: "PCON", label: "New", tab: "new", count: data.needs.PCON, urgent: data.urgentByStatus.PCON, hint: "Awaiting acceptance" },
    { status: "PAMM", label: "Amended", tab: "amended", count: data.needs.PAMM, urgent: data.urgentByStatus.PAMM, hint: "Changes to accept" },
    {
      status: "PCAN",
      label: "Cancelled",
      tab: "cancelled",
      count: data.needs.PCAN,
      urgent: data.urgentByStatus.PCAN,
      hint: data.needs.cancelWithDriver
        ? `${data.needs.cancelWithDriver} with a driver, will be removed`
        : "Cancellations to accept",
    },
  ] as const;

  return (
    <section aria-labelledby="needs-action" className="flex flex-col gap-3">
      <h2 id="needs-action" className="text-lg font-semibold">
        Needs action
      </h2>
      <div className="grid grid-cols-3 gap-2.5 md:gap-4">
        {tiles.map((t) => (
          <Link
            key={t.status}
            href={`/pending?tab=${t.tab}`}
            className={cn(
              "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:gap-2.5 md:p-4",
              // Only a tile with something travelling within 24 hours is outlined in red.
              t.urgent > 0 ? "border-destructive ring-1 ring-destructive" : "border-border",
            )}
            aria-label={`${t.count} ${t.tab} awaiting acceptance${t.urgent ? `, ${t.urgent} within 24 hours` : ""}`}
          >
            <StatusBadge status={t.status} label={t.label} className="self-start" />
            <span className="text-3xl leading-none font-bold tabular-nums md:text-4xl">{t.count}</span>
            {/* Phones: a short urgent line only; from md the full hint. */}
            {t.urgent > 0 ? (
              <span className="text-xs font-semibold text-destructive md:hidden">{t.urgent} urgent</span>
            ) : null}
            <span className="hidden text-sm text-muted-foreground md:block">
              {t.urgent > 0 ? <span className="font-semibold text-destructive">{t.urgent} within 24 h. </span> : null}
              {t.hint}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function DayCounts({ day }: { day: DaySummary }) {
  return (
    <>
      <span className="text-sm text-muted-foreground tabular-nums">
        {day.jobs.length} {day.jobs.length === 1 ? "job" : "jobs"}
      </span>
      {day.withoutDriver > 0 ? (
        <span className="inline-flex h-6 items-center rounded-full border border-border px-2.5 text-xs font-semibold whitespace-nowrap text-muted-foreground">
          {day.withoutDriver} without driver
        </span>
      ) : null}
    </>
  );
}

function TodayCard({ day }: { day: DaySummary }) {
  return (
    <Card className="gap-0 py-0 lg:col-span-2">
      <CardHeader className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-4 [.border-b]:pb-4">
        <CardTitle className="text-lg">
          <h2>Today</h2>
        </CardTitle>
        <DayCounts day={day} />
        <Link href="/day" className="ml-auto text-sm font-semibold text-link hover:underline">
          Open day sheet
        </Link>
      </CardHeader>
      <CardContent className="p-3 md:p-0">
        {day.jobs.length ? (
          <JobList jobs={day.jobs} label="Today's jobs" />
        ) : (
          <p className="px-4 py-8 text-center text-muted-foreground">No jobs today. Accepted bookings with a pickup today appear here.</p>
        )}
      </CardContent>
    </Card>
  );
}

function TomorrowCard({ day }: { day: DaySummary }) {
  const next = day.jobs.slice(0, 3);
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CardTitle className="text-lg">
          <h2>Tomorrow</h2>
        </CardTitle>
        <DayCounts day={day} />
      </CardHeader>
      <CardContent>
        {next.length ? (
          <ul className="flex flex-col divide-y" aria-label="First pickups tomorrow">
            {next.map((j) => (
              <li key={j.journeyId} className="py-2 first:pt-0 last:pb-0">
                <Link href={`/bookings/${encodeURIComponent(j.ref)}`} className="flex items-start gap-3 hover:underline">
                  <span className="w-12 shrink-0 font-bold tabular-nums">{formatTravelTime(j.pickupAt)}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block break-words">
                      {j.from} <span className="text-muted-foreground">to</span> {j.to}
                    </span>
                    <span className="mt-1 block text-muted-foreground">{j.driverName ?? <NoDriverBadge />}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No jobs tomorrow yet.</p>
        )}
        {day.jobs.length > next.length ? (
          <Link href="/day" className="mt-3 inline-block text-sm font-semibold text-link hover:underline">
            {day.jobs.length - next.length} more on the day sheet
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}

function OpenQueries({ data }: { data: DashboardData }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <MessageCircleQuestion className="size-5 text-status-query-foreground" aria-hidden />
          <h2>Open queries</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.openQueries.length ? (
          <ul className="flex flex-col divide-y">
            {data.openQueries.map((q) => (
              <li key={q.bookingId} className="py-2.5 first:pt-0 last:pb-0">
                <Link href={`/bookings/${encodeURIComponent(q.ref)}`} className="group flex flex-col gap-0.5">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-mono text-sm whitespace-nowrap text-link group-hover:underline">{q.ref}</span>
                    {q.firstPickupAt ? (
                      <span className="text-xs text-muted-foreground">travels {formatTravel(q.firstPickupAt)}</span>
                    ) : null}
                  </span>
                  {q.latestNote ? <span className="line-clamp-2 text-sm break-words">{q.latestNote}</span> : null}
                  {q.latestNoteAt ? <span className="text-xs text-muted-foreground">{formatSystem(q.latestNoteAt)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No open queries.</p>
        )}
      </CardContent>
    </Card>
  );
}

const RUN_RESULT: Record<string, string> = { success: "OK", partial: "Finished with errors", failed: "Failed", running: "Running" };

function SyncHealth({ data }: { data: DashboardData }) {
  const run = data.sync.lastRun;
  const failed = run?.status === "failed" || run?.status === "partial";
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <RefreshCw className="size-5 text-muted-foreground" aria-hidden />
          <h2>Sync health</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Last run</dt>
            <dd className={cn("font-semibold", failed && "text-destructive")}>
              {run ? `${formatSystem(run.finishedAt ?? run.startedAt)}, ${RUN_RESULT[run.status] ?? run.status}` : "No runs yet"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last success</dt>
            <dd className="font-semibold">{data.sync.lastSuccessAt ? formatSystem(data.sync.lastSuccessAt) : "Never"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Changed</dt>
            <dd className="font-semibold tabular-nums">
              {run ? `${run.bookingsChanged} of ${run.bookingsSeen} bookings` : "None"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">API</dt>
            <dd className="font-semibold">
              {HTX_VERSION}, {htxEnvironment()}
            </dd>
          </div>
        </dl>
        <Link href="/sync" className="text-sm font-semibold text-link hover:underline">
          View sync log
        </Link>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-6 w-56" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-6 w-32" />
        <div className="grid grid-cols-3 gap-2.5 md:gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl md:h-32" />
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-96 rounded-xl lg:col-span-2" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
