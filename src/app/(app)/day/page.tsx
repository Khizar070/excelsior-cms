import { Baby, CalendarCheck, ChevronLeft, ChevronRight, Filter, MapPinned, Package, PlaneLanding, PlaneTakeoff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoDriverBadge, StatusBadge } from "@/components/bookings/status-badge";
import { AssignButton, InlineDriverPicker } from "@/components/dispatch/assign-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { formatPax, formatTravelTime } from "@/lib/format";
import { addDays, dateInZone } from "@/lib/time";
import { cn } from "@/lib/utils";
import { dayJobs, driversAssigned, isUnassigned, type DayJob } from "@/modules/dispatch/day";
import { fleetOptions, type FleetOptions } from "@/modules/dispatch/fleet";
import { formatPhone } from "@/modules/dispatch/phone";
import { requiredVehicles, sendState } from "@/modules/dispatch/status";
import { DatePicker, PrintButton } from "./day-controls";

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
  for (const j of all) byVehicle.set(j.vehicleName ?? "Not given", (byVehicle.get(j.vehicleName ?? "Not given") ?? 0) + 1);
  const dayLabel = longDay.format(new Date(`${date}T00:00:00Z`));
  const relative = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : null;

  return (
    <div className="flex flex-col gap-4">
      {/* ── Screen ── */}
      <div className="flex flex-col gap-4 print:hidden">
        <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-0.5">
            <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Day sheet</h1>
            <p className="text-muted-foreground">
              {relative ? <span className="font-semibold text-foreground">{relative}, </span> : null}
              {dayLabel}
            </p>
          </div>
          <nav aria-label="Choose day" className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="grid grid-cols-4 gap-1.5 sm:flex">
              <Button asChild variant="outline" className="min-h-11 px-2 lg:min-h-9">
                <Link href={href(addDays(date, -1))} aria-label="Previous day">
                  <ChevronLeft aria-hidden />
                  <span className="hidden sm:inline">Previous</span>
                </Link>
              </Button>
              <Button asChild variant={date === today ? "secondary" : "outline"} className="min-h-11 px-2 lg:min-h-9">
                <Link href={href(today)} aria-current={date === today ? "date" : undefined}>
                  Today
                </Link>
              </Button>
              <Button asChild variant={date === addDays(today, 1) ? "secondary" : "outline"} className="min-h-11 px-2 lg:min-h-9">
                <Link href={href(addDays(today, 1))} aria-current={date === addDays(today, 1) ? "date" : undefined}>
                  Tomorrow
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11 px-2 lg:min-h-9">
                <Link href={href(addDays(date, 1))} aria-label="Next day">
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            </div>
            <div className="flex gap-1.5">
              <div className="flex-1">
                <DatePicker date={date} unassigned={unassignedOnly} />
              </div>
              <PrintButton />
            </div>
          </nav>
        </header>

        <section aria-label="Summary" className="grid grid-cols-2 gap-2 md:grid-cols-[auto_auto_1fr]">
          <Stat label="Jobs" value={all.length} />
          <Stat label="Need a driver" value={unassigned} alert={unassigned > 0} />
          <div className="col-span-2 flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3 md:col-span-1">
            <span className="text-xs text-muted-foreground">By vehicle type</span>
            {byVehicle.size ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {[...byVehicle.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, n]) => (
                    <li key={name} className="min-w-0 break-words">
                      <span className="font-semibold tabular-nums">{n}</span> {name}
                    </li>
                  ))}
              </ul>
            ) : (
              <span className="text-sm text-muted-foreground">None</span>
            )}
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
            <MobileList jobs={jobs} fleet={fleet} />
            <DesktopTable jobs={jobs} fleet={fleet} />
          </>
        )}
      </div>

      {/* ── Print ── */}
      <PrintSheet jobs={jobs} dayLabel={dayLabel} unassignedOnly={unassignedOnly} total={all.length} unassigned={unassigned} />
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

const KIND_ICON = { arrival: PlaneLanding, departure: PlaneTakeoff, tailormade: MapPinned } as const;

function KindIcon({ kind, className }: { kind: DayJob["kind"]; className?: string }) {
  const Icon = KIND_ICON[kind];
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden />;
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

// ───────────────────────── Mobile: grouped by hour, cards ─────────────────────────

function MobileList({ jobs, fleet }: { jobs: DayJob[]; fleet: FleetOptions }) {
  const groups = new Map<string, DayJob[]>();
  for (const j of jobs) {
    const h = j.pickupAt ? `${formatTravelTime(j.pickupAt).slice(0, 2)}:00` : "No time";
    groups.set(h, [...(groups.get(h) ?? []), j]);
  }
  return (
    <div className="flex flex-col gap-4 md:hidden">
      {[...groups.entries()].map(([hour, list]) => (
        <section key={hour} aria-label={`From ${hour}`} className="flex flex-col gap-2">
          <h2 className="sticky top-14 z-10 -mx-4 bg-background/95 px-4 py-1 text-sm font-semibold text-muted-foreground backdrop-blur tabular-nums">
            {hour}
          </h2>
          <ul className="flex flex-col gap-3">
            {list.map((j) => {
              return (
                <li key={j.journeyId} className="flex flex-col gap-2 rounded-xl border bg-card p-3.5 text-card-foreground">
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
                    <span className="tabular-nums">{formatPax(j.adults, j.children, j.infants)}</span>
                    <span className="min-w-0 break-words">{j.vehicleName ?? "Vehicle not given"}</span>
                  </div>
                  <Extras j={j} />
                  <div className="flex items-center justify-between gap-2 border-t pt-2">
                    <span className="min-w-0 text-sm">
                      <DriversText j={j} />
                    </span>
                    <AssignButton model={j.assign} fleet={fleet} size="sm" className="shrink-0" />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ───────────────────────── Desktop: table with inline picker ─────────────────────────

function DesktopTable({ jobs, fleet }: { jobs: DayJob[]; fleet: FleetOptions }) {
  return (
    <div className="hidden rounded-xl border md:block">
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
        <TableBody>
          {jobs.map((j) => (
            <TableRow key={j.journeyId} className="align-top">
              <TableCell className="pl-4">
                <div className="flex items-center gap-1.5">
                  <KindIcon kind={j.kind} className="text-muted-foreground" />
                  <Link href={bookingHref(j.ref)} className="font-bold tabular-nums hover:underline">
                    {formatTravelTime(j.pickupAt)}
                  </Link>
                </div>
                <div className="text-xs text-muted-foreground">{j.assign.kindLabel}</div>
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
                <span className="tabular-nums">{formatPax(j.adults, j.children, j.infants)}</span>
                {/* Vehicle type sits here from md to xl, in its own column from xl. */}
                <span className="block text-muted-foreground xl:hidden">{j.vehicleName ?? "Vehicle not given"}</span>
                <Extras j={j} className="mt-1" />
              </TableCell>
              <TableCell className="hidden min-w-24 whitespace-normal xl:table-cell">{j.vehicleName ?? "Not given"}</TableCell>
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
      </Table>
    </div>
  );
}

// ───────────────────────── Print: black and white, one line per job ─────────────────────────

function PrintSheet({ jobs, dayLabel, unassignedOnly, total, unassigned }: { jobs: DayJob[]; dayLabel: string; unassignedOnly: boolean; total: number; unassigned: number }) {
  return (
    <div className="hidden text-[10pt] leading-snug text-black print:block">
      <div className="mb-2 flex items-baseline justify-between border-b-2 border-black pb-1">
        <h1 className="text-[14pt] font-bold">Day sheet · {dayLabel}</h1>
        <span>
          {total} jobs · {unassigned} without driver{unassignedOnly ? " · unassigned only" : ""} · times are UK local
        </span>
      </div>
      {jobs.length === 0 ? (
        <p>No jobs.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="py-1 pr-2">Time</th>
              <th className="pr-2">Type</th>
              <th className="pr-2">Ref</th>
              <th className="pr-2">From → To</th>
              <th className="pr-2">Flight</th>
              <th className="pr-2">Pax</th>
              <th className="pr-2">Vehicle / extras</th>
              <th className="pr-2">Passenger</th>
              <th>Driver</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => {
              const drivers = j.assign.current.filter((a) => a.driverName);
              return (
                <tr key={j.journeyId} className="break-inside-avoid border-b border-black/40 align-top">
                  <td className="py-1 pr-2 font-bold tabular-nums">{formatTravelTime(j.pickupAt)}</td>
                  <td className="pr-2">{j.assign.kindLabel}</td>
                  <td className="pr-2 font-mono whitespace-nowrap">{j.ref}</td>
                  <td className="pr-2">
                    {j.assign.from} → {j.assign.to}
                  </td>
                  <td className="pr-2 font-mono whitespace-nowrap">{j.transportNumber ?? ""}</td>
                  <td className="pr-2 whitespace-nowrap tabular-nums">{formatPax(j.adults, j.children, j.infants)}</td>
                  <td className="pr-2">
                    {j.vehicleName ?? ""}
                    {j.extras.length ? <span className="font-bold">{` · ${j.extras.map((e) => e.text).join(", ")}`}</span> : null}
                  </td>
                  <td className="pr-2">
                    {j.leadName ?? ""}
                    {j.leadPhone ? <span className="block font-mono whitespace-nowrap">{j.leadPhone}</span> : null}
                  </td>
                  <td>
                    {drivers.length
                      ? drivers.map((a) => (
                          <span key={a.id} className="block">
                            {a.driverName}
                            {a.driverPhone ? <span className="font-mono whitespace-nowrap"> {formatPhone(a.driverPhone)}</span> : null}
                            {a.registration ? <span className="font-mono"> · {a.registration}</span> : null}
                          </span>
                        ))
                      : "NO DRIVER"}
                    {drivers.length && isUnassigned(j) ? (
                      <span className="block font-bold">{`NEEDS ${requiredVehicles(j.assign.unitType, j.assign.unitCount) - drivers.length} MORE`}</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

function DaySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading day sheet">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-11 w-full rounded-lg" />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="col-span-2 h-20 rounded-xl md:col-span-1" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-32 w-full rounded-xl md:h-14" />
      ))}
    </div>
  );
}
