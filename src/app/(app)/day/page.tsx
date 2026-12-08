import { Baby, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Filter, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { KindIcon } from "@/components/bookings/kind-icon";
import { Pax } from "@/components/bookings/pax";
import { NoDriverBadge, StatusBadge } from "@/components/bookings/status-badge";
import { AssignButton, InlineDriverPicker } from "@/components/dispatch/assign-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { formatPax, formatPaxTotal, formatTravelTime, formatVehicleName } from "@/lib/format";
import { addDays, dateInZone } from "@/lib/time";
import { cn } from "@/lib/utils";
import { dayJobs, driversAssigned, isUnassigned, type DayJob } from "@/modules/dispatch/day";
import { fleetOptions, type FleetOptions } from "@/modules/dispatch/fleet";
import { requiredVehicles, sendState } from "@/modules/dispatch/status";
import { DayDatePicker, DayDateStrip } from "./day-controls";

export const metadata: Metadata = { title: "Day sheet · Excelsior" };

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function validDate(v: unknown): string | null {
  if (typeof v !== "string" || !YMD.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

const longDay = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function DayPage({ searchParams }: PageProps<"/day">) {
  return (
    <Suspense fallback={<DaySkeleton />}>
      <Day searchParams={searchParams} />
    </Suspense>
  );
}

async function Day({ searchParams }: { searchParams: PageProps<"/day">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  const today = dateInZone(new Date(), "Europe/London");
  const date = validDate(sp.date) ?? today;
  const unassignedOnly = sp.unassigned === "1";
  const [all, fleet] = await Promise.all([dayJobs(date), fleetOptions()]);
  const jobs = unassignedOnly ? all.filter(isUnassigned) : all;

  const href = (d: string, u = unassignedOnly) => `/day?date=${d}${u ? "&unassigned=1" : ""}`;
  const unassigned = all.filter(isUnassigned).length;
  const byVehicle = new Map<string, number>();
  for (const j of all) {
    const name = formatVehicleName(j.vehicleName) ?? "Not given";
    byVehicle.set(name, (byVehicle.get(name) ?? 0) + 1);
  }
  const vehicles = [...byVehicle.entries()].sort((a, b) => b[1] - a[1]);
  const dayLabel = longDay.format(new Date(`${date}T00:00:00Z`));
  const relative = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : null;

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Day sheet</h1>

      {/* ── Phones: date strip, then compact chips ── */}
      <div className="flex flex-col gap-2 md:hidden">
        <DayDateStrip
          date={date}
          prev={addDays(date, -1)}
          next={addDays(date, 1)}
          today={today}
          relative={relative}
          unassigned={unassignedOnly}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-8 items-center rounded-full border bg-card px-3 text-sm">
            <span className="font-semibold tabular-nums">{all.length}</span>&nbsp;{all.length === 1 ? "job" : "jobs"}
          </span>
          {/* "Need a driver" doubles as the unassigned-only filter. */}
          <Link
            href={href(date, !unassignedOnly)}
            aria-pressed={unassignedOnly}
            aria-label={`${unassigned} need a driver. ${unassignedOnly ? "Showing only these; tap to show all" : "Tap to show only these"}`}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              unassigned > 0 ? "border-destructive/50 text-destructive" : "bg-card",
              unassignedOnly && "bg-secondary",
            )}
          >
            <Filter className="size-3.5" aria-hidden />
            <span className="font-semibold tabular-nums">{unassigned}</span> need a driver
          </Link>
          {vehicles.length ? (
            <details className="group w-full">
              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1 rounded-full px-1 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden">
                By vehicle type
                <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <VehicleList vehicles={vehicles} className="mt-1 rounded-xl border bg-card p-3" />
            </details>
          ) : null}
        </div>
        {unassignedOnly ? <p className="text-sm text-muted-foreground">Showing {jobs.length} of {all.length}</p> : null}
      </div>

      {/* ── md and up: day navigation, summary tiles, filter ── */}
      <div className="hidden flex-col gap-4 md:flex">
        <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <p className="text-muted-foreground">
            {relative ? <span className="font-semibold text-foreground">{relative}, </span> : null}
            {dayLabel}
          </p>
          <nav aria-label="Choose day" className="flex flex-wrap items-center gap-1.5">
            <Button asChild variant="outline" className="min-h-11 px-2 lg:min-h-9">
              <Link href={href(addDays(date, -1))} aria-label="Previous day">
                <ChevronLeft aria-hidden />
                Previous
              </Link>
            </Button>
            <Button asChild variant={date === today ? "secondary" : "outline"} className="min-h-11 px-3 lg:min-h-9">
              <Link href={href(today)} aria-current={date === today ? "date" : undefined}>
                Today
              </Link>
            </Button>
            <Button asChild variant={date === addDays(today, 1) ? "secondary" : "outline"} className="min-h-11 px-3 lg:min-h-9">
              <Link href={href(addDays(today, 1))} aria-current={date === addDays(today, 1) ? "date" : undefined}>
                Tomorrow
              </Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11 px-2 lg:min-h-9">
              <Link href={href(addDays(date, 1))} aria-label="Next day">
                Next
                <ChevronRight aria-hidden />
              </Link>
            </Button>
            <DayDatePicker date={date} unassigned={unassignedOnly} />
          </nav>
        </header>

        <section aria-label="Summary" className="grid grid-cols-[auto_auto_1fr] gap-2">
          <Stat label="Jobs" value={all.length} />
          <Stat label="Need a driver" value={unassigned} alert={unassigned > 0} />
          <div className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3">
            <span className="text-xs text-muted-foreground">By vehicle type</span>
            {vehicles.length ? <VehicleList vehicles={vehicles} /> : <span className="text-sm text-muted-foreground">None</span>}
          </div>
        </section>

        <div className="flex items-center gap-2">
          <Button asChild variant={unassignedOnly ? "secondary" : "outline"} className="min-h-11 lg:min-h-9" aria-pressed={unassignedOnly}>
            <Link href={href(date, !unassignedOnly)}>
              <Filter aria-hidden />
              Unassigned only{unassignedOnly ? " (on)" : ""}
            </Link>
          </Button>
          {unassignedOnly ? <span className="text-sm text-muted-foreground">Showing {jobs.length} of {all.length}</span> : null}
        </div>
      </div>

      {jobs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <CalendarCheck className="size-6" aria-hidden />
            </span>
            <p className="max-w-md text-muted-foreground">
              {all.length === 0
                ? "No jobs on this day. Accepted and pending bookings with a pickup on this date appear here."
                : "Every job on this day has all its drivers."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <CardList jobs={jobs} fleet={fleet} />
          <DesktopTable jobs={jobs} fleet={fleet} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-0.5 rounded-xl border bg-card p-3", alert && "border-destructive/50")}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-2xl font-bold tabular-nums", alert && "text-destructive")}>{value}</span>
    </div>
  );
}

function VehicleList({ vehicles, className }: { vehicles: [string, number][]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm", className)}>
      {vehicles.map(([name, n]) => (
        <li key={name} className="min-w-0 break-words">
          <span className="font-semibold tabular-nums">{n}</span> {name}
        </li>
      ))}
    </ul>
  );
}

/** Every optional extra; child, infant and booster seats highlighted with the child-seat icon. */
function Extras({ j, className }: { j: DayJob; className?: string }) {
  if (!j.extras.length) return null;
  return (
    <ul className={cn("flex flex-col gap-0.5 text-xs", className)} aria-label="Extras">
      {j.extras.map((e, i) => (
        <li key={i} className={cn("flex items-start gap-1", e.seat ? "font-semibold text-status-new-foreground" : "text-muted-foreground")}>
          {e.seat ? <Baby className="mt-px size-3.5 shrink-0" aria-label="Child seat" /> : <Package className="mt-px size-3.5 shrink-0" aria-hidden />}
          <span className="min-w-0 break-words">{e.text}</span>
        </li>
      ))}
    </ul>
  );
}

function JobPax({ j }: { j: DayJob }) {
  return <Pax total={formatPaxTotal(j.adults, j.children, j.infants)} detail={formatPax(j.adults, j.children, j.infants)} />;
}

/** "Daniel Okafor" / "1 of 3 drivers: Daniel Okafor" / No driver badge. */
function DriversText({ j }: { j: DayJob }) {
  const names = driverNames(j);
  const need = requiredVehicles(j.assign.unitType, j.assign.unitCount);
  if (!names.length) return <NoDriverBadge />;
  const drafts = j.assign.current.filter((a) => a.driverId && sendState(a).needsSend);
  return (
    <span className="flex min-w-0 flex-col">
      <span className="break-words">
        {need > names.length ? <span className="font-semibold text-destructive">{`${names.length} of ${need} drivers: `}</span> : null}
        {names.join(", ")}
      </span>
      {drafts.length ? <span className="text-xs text-muted-foreground first-letter:uppercase">{sendState(drafts[0]).label}</span> : null}
    </span>
  );
}

function bookingHref(ref: string) {
  return `/bookings/${encodeURIComponent(ref)}`;
}

function driverNames(j: DayJob) {
  return j.assign.current.filter((a) => a.driverName).map((a) => a.driverName!);
}

// Jobs grouped by part of the day, by local pickup time.
const PARTS = [
  { key: "morning", label: "Morning", until: 12 },
  { key: "afternoon", label: "Afternoon", until: 18 },
  { key: "evening", label: "Evening", until: 24 },
] as const;

function groupByPart(jobs: DayJob[]) {
  const groups: { key: string; label: string; jobs: DayJob[] }[] = [];
  for (const j of jobs) {
    const hour = j.pickupAt ? j.pickupAt.getUTCHours() : null; // wall-clock fields (lib/time.ts)
    const part = hour === null ? { key: "none", label: "No time" } : PARTS.find((p) => hour < p.until)!;
    const g = groups.find((x) => x.key === part.key);
    if (g) g.jobs.push(j);
    else groups.push({ key: part.key, label: part.label, jobs: [j] });
  }
  return groups;
}

/** Amber marker on the left edge of a job that still needs a driver. */
const NEEDS_DRIVER = "border-l-4 border-l-status-new-foreground";

// ───────────────────────── Phones and tablets: cards (two columns from md) ─────────────────────────

function CardList({ jobs, fleet }: { jobs: DayJob[]; fleet: FleetOptions }) {
  return (
    <div className="flex flex-col gap-4 lg:hidden">
      {groupByPart(jobs).map((g) => (
        <section key={g.key} aria-labelledby={`part-${g.key}`} className="flex flex-col gap-2">
          <h2
            id={`part-${g.key}`}
            className="sticky top-14 z-10 -mx-4 bg-background/95 px-4 py-1 text-sm font-semibold text-muted-foreground backdrop-blur md:-mx-6 md:px-6"
          >
            {g.label} <span className="font-normal tabular-nums">· {g.jobs.length}</span>
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {g.jobs.map((j) => (
              <li
                key={j.journeyId}
                className={cn("flex flex-col gap-2 rounded-xl border bg-card p-3.5 text-card-foreground", isUnassigned(j) && NEEDS_DRIVER)}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tabular-nums">{formatTravelTime(j.pickupAt)}</span>
                  <KindIcon kind={j.kind} className="text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">{j.assign.kindLabel}</span>
                  <StatusBadge status={j.status} className="ml-auto" />
                </div>
                <Link href={bookingHref(j.ref)} className="font-medium break-words hover:underline">
                  {j.assign.from} <span className="font-normal text-muted-foreground">to</span> {j.assign.to}
                </Link>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {j.transportNumber ? <span className="font-mono whitespace-nowrap">{j.transportNumber}</span> : null}
                  <JobPax j={j} />
                  <span className="min-w-0 break-words">{formatVehicleName(j.vehicleName) ?? "Vehicle not given"}</span>
                </div>
                <Extras j={j} />
                <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2">
                  <span className="min-w-0 text-sm">
                    <DriversText j={j} />
                  </span>
                  <AssignButton model={j.assign} fleet={fleet} size="sm" className="shrink-0" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ───────────────────────── Desktop: table with inline picker ─────────────────────────

function DesktopTable({ jobs, fleet }: { jobs: DayJob[]; fleet: FleetOptions }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border lg:block">
      <Table aria-label="Jobs">
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead className="pl-4">Time</TableHead>
            <TableHead>Route</TableHead>
            <TableHead>
              Pax<span className="xl:hidden"> and vehicle</span>
            </TableHead>
            <TableHead className="hidden xl:table-cell">Vehicle type</TableHead>
            <TableHead>Driver</TableHead>
            <TableHead className="pr-4">Status</TableHead>
          </TableRow>
        </TableHeader>
        {groupByPart(jobs).map((g) => (
          <TableBody key={g.key} aria-labelledby={`row-${g.key}`}>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead id={`row-${g.key}`} colSpan={6} scope="colgroup" className="h-8 pl-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {g.label} <span className="font-normal normal-case tabular-nums">· {g.jobs.length} {g.jobs.length === 1 ? "job" : "jobs"}</span>
              </TableHead>
            </TableRow>
            {g.jobs.map((j) => (
              <TableRow key={j.journeyId} className="align-top">
                {/* Every row has the left border so text lines up; it is amber when a driver is missing. */}
                <TableCell className={cn("border-l-4 border-l-transparent pl-3", isUnassigned(j) && "border-l-status-new-foreground")}>
                  <div className="flex items-center gap-1.5">
                    <KindIcon kind={j.kind} className="text-muted-foreground" />
                    <Link href={bookingHref(j.ref)} className="font-bold tabular-nums hover:underline">
                      {formatTravelTime(j.pickupAt)}
                    </Link>
                  </div>
                  <div className="text-xs text-muted-foreground">{j.assign.kindLabel}</div>
                  {isUnassigned(j) ? <span className="sr-only">Needs a driver</span> : null}
                </TableCell>
                <TableCell className="min-w-44 whitespace-normal">
                  <div className="font-medium">{j.assign.from}</div>
                  <div className="text-muted-foreground">to {j.assign.to}</div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                    <span className="font-mono">{j.ref}</span>
                    {j.transport ? <span className="font-mono">{j.transport}</span> : null}
                  </div>
                </TableCell>
                <TableCell className="max-w-56 min-w-32 whitespace-normal">
                  <JobPax j={j} />
                  {/* Vehicle type sits here up to xl, in its own column from xl. */}
                  <span className="block text-muted-foreground xl:hidden">{formatVehicleName(j.vehicleName) ?? "Vehicle not given"}</span>
                  <Extras j={j} className="mt-1" />
                </TableCell>
                <TableCell className="hidden min-w-24 whitespace-normal xl:table-cell">{formatVehicleName(j.vehicleName) ?? "Not given"}</TableCell>
                <TableCell>
                  <InlineDriverPicker model={j.assign} fleet={fleet} jobLabel={`${formatTravelTime(j.pickupAt)} ${j.assign.kindLabel.toLowerCase()} ${j.ref}`} />
                  {driversAssigned(j) > 0 && isUnassigned(j) ? (
                    <span className="mt-0.5 block text-xs font-semibold text-destructive">
                      {driversAssigned(j)} of {requiredVehicles(j.assign.unitType, j.assign.unitCount)} drivers
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="pr-4">
                  <StatusBadge status={j.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        ))}
      </Table>
    </div>
  );
}

function DaySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading day sheet">
      <Skeleton className="h-11 w-full rounded-lg md:h-8 md:w-48" />
      <div className="flex gap-2 md:hidden">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="h-8 w-36 rounded-full" />
      </div>
      <div className="hidden grid-cols-3 gap-2 md:grid">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-32 w-full rounded-xl lg:h-14" />
      ))}
    </div>
  );
}
