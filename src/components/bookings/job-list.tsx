import { Baby } from "lucide-react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPax, formatPaxTotal, formatTravelTime, formatVehicleName } from "@/lib/format";
import type { Job } from "@/modules/bookings/jobs";
import { KindIcon } from "./kind-icon";
import { Pax } from "./pax";
import { NoDriverBadge, StatusBadge } from "./status-badge";

// Jobs (one pickup each): table from md, cards below md (docs/07-design-system.md, Responsive rules).

function bookingHref(ref: string) {
  return `/bookings/${encodeURIComponent(ref)}`;
}

function ChildSeat() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-status-new-foreground">
      <Baby className="size-3.5" aria-hidden />
      Child seat
    </span>
  );
}

function Driver({ job }: { job: Job }) {
  return job.driverName ? <span className="whitespace-nowrap">{job.driverName}</span> : <NoDriverBadge />;
}

function JobPax({ job }: { job: Job }) {
  return <Pax total={formatPaxTotal(job.adults, job.children, job.infants)} detail={formatPax(job.adults, job.children, job.infants)} />;
}

export function JobList({ jobs, label }: { jobs: Job[]; label: string }) {
  return (
    <>
      {/* Cards below md */}
      <ul className="flex flex-col gap-3 md:hidden" aria-label={label}>
        {jobs.map((j) => (
          <li key={j.journeyId}>
            <Link
              href={bookingHref(j.ref)}
              className="flex flex-col gap-1.5 rounded-xl border bg-card p-3.5 text-card-foreground transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tabular-nums">{formatTravelTime(j.pickupAt)}</span>
                <KindIcon kind={j.kind} className="text-muted-foreground" />
                <span className="text-sm text-muted-foreground">{j.kindLabel}</span>
                <StatusBadge status={j.status} className="ml-auto" />
              </div>
              <p className="font-medium break-words">
                {j.fromShort} <span className="font-normal text-muted-foreground">→</span> {j.toShort}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {j.transportNumber ? <span className="font-mono whitespace-nowrap">{j.transportNumber}</span> : null}
                <JobPax job={j} />
                {j.childSeat ? <ChildSeat /> : null}
                <span className="ml-auto text-foreground">
                  <Driver job={j} />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {/* Table from md */}
      <div className="hidden md:block">
        <Table aria-label={label}>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead className="pl-4">Pickup</TableHead>
              <TableHead>Route</TableHead>
              <TableHead>Pax</TableHead>
              <TableHead className="hidden xl:table-cell">Vehicle</TableHead>
              <TableHead>Driver</TableHead>
              <TableHead className="pr-4">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {jobs.map((j) => (
              <TableRow key={j.journeyId} className="align-top">
                <TableCell className="pl-4">
                  <div className="flex items-center gap-1.5">
                    <KindIcon kind={j.kind} className="text-muted-foreground" />
                    <Link href={bookingHref(j.ref)} className="font-bold tabular-nums hover:underline">
                      {formatTravelTime(j.pickupAt)}
                    </Link>
                    <span className="sr-only">{j.kindLabel}</span>
                  </div>
                </TableCell>
                <TableCell className="min-w-48 whitespace-normal">
                  <div className="font-medium" title={`${j.from} to ${j.to}`}>
                    {j.fromShort} <span className="font-normal text-muted-foreground">→</span> {j.toShort}
                  </div>
                  {j.transportNumber ? <div className="font-mono text-xs text-muted-foreground">{j.transportNumber}</div> : null}
                </TableCell>
                <TableCell>
                  <JobPax job={j} />
                  {j.childSeat ? (
                    <div>
                      <ChildSeat />
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="hidden whitespace-normal xl:table-cell">{formatVehicleName(j.vehicleName) ?? "Not given"}</TableCell>
                <TableCell>
                  <Driver job={j} />
                </TableCell>
                <TableCell className="pr-4">
                  <StatusBadge status={j.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
