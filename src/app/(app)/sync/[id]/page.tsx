import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatDuration, RUN_KIND_LABEL, RunStatusBadge } from "@/components/sync/run-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatSystem, formatTravel } from "@/lib/format";
import { getRun, type RunDetail } from "@/modules/audit/sync-log";

export const metadata: Metadata = { title: "Sync run · Excelsior" };

const REF_RE = /^[a-zA-Z0-9]{2,5}-[0-9]{6,}$/;

export default function SyncRunPage({ params }: PageProps<"/sync/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Button asChild variant="ghost" className="min-h-11 self-start px-2 lg:min-h-9">
        <Link href="/sync">
          <ArrowLeft aria-hidden /> Sync log
        </Link>
      </Button>
      <Suspense fallback={<RunSkeleton />}>
        <Run params={params} />
      </Suspense>
    </div>
  );
}

async function Run({ params }: { params: PageProps<"/sync/[id]">["params"] }) {
  await requireUser();
  const { id } = await params;
  const run = await getRun(id.slice(0, 40));
  if (!run) notFound();
  return <RunView run={run} />;
}

function RefLink({ value }: { value: string }) {
  if (!REF_RE.test(value)) return <span className="font-mono">{value}</span>;
  return (
    <Link href={`/bookings/${encodeURIComponent(value)}`} className="font-mono text-link hover:underline">
      {value}
    </Link>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function RunView({ run }: { run: RunDetail }) {
  const fmtWindow = run.kind === "reconcile" ? formatTravel : formatSystem;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold tracking-tight lg:text-2xl">
          {RUN_KIND_LABEL[run.kind]}, {formatSystem(run.startedAt)}
        </h1>
        <RunStatusBadge status={run.status} />
      </div>

      <Card>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Fact label="Started (UK)">{formatSystem(run.startedAt)}</Fact>
            <Fact label="Duration">{formatDuration(run.startedAt, run.finishedAt)}</Fact>
            <Fact label="Pages">{run.pages}</Fact>
            <Fact label="Bookings seen / changed">
              {run.bookingsSeen} / {run.bookingsChanged}
            </Fact>
            <div className="col-span-2 md:col-span-4">
              <Fact label={run.kind === "reconcile" ? "Window (UK local travel time)" : "Window (UK time)"}>
                {fmtWindow(run.windowFrom)} to {fmtWindow(run.windowTo)}
              </Fact>
            </div>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className={run.errors.length ? "border-destructive/60" : undefined}>
          <CardHeader>
            <CardTitle>Errors ({run.errors.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {run.errors.length === 0 ? (
              <p className="text-muted-foreground">No errors.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {run.errors.map((e, i) => (
                  <li key={i} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {e.ref ? <RefLink value={e.ref} /> : null}
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {e.stage} / {e.category}
                      </span>
                    </div>
                    <p className="text-sm break-words">{e.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Warnings ({run.warnings.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {run.warnings.length === 0 ? (
              <p className="text-muted-foreground">No warnings.</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                {run.warnings.map((w, i) => (
                  <li key={i} className="break-words">
                    {w}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bookings changed ({run.bookingsChanged})</CardTitle>
        </CardHeader>
        <CardContent>
          {run.changedRefs.length === 0 ? (
            <p className="text-muted-foreground">
              {run.bookingsChanged ? "This run was recorded before changed refs were kept." : "Nothing new or changed."}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {run.changedRefs.map((ref) => (
                <li key={ref}>
                  <RefLink value={ref} />
                </li>
              ))}
            </ul>
          )}
          {run.changedRefs.length && run.bookingsChanged > run.changedRefs.length ? (
            <p className="mt-2 text-sm text-muted-foreground">Showing the first {run.changedRefs.length}.</p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}

function RunSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading sync run">
      <Skeleton className="h-8 w-72 rounded-lg" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}
