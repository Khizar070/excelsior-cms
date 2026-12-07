// Day sheet (docs/08-screens.md section 7): every job with a pickup on one local day.
import type { BookingStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { JOB_STATUSES } from "@/modules/bookings/jobs";
import { hasChildSeat, transportLine, transportNumber } from "@/modules/bookings/present";
import { assignInclude, toAssignModel, type AssignModel } from "./assign-model";
import { needsDriver } from "./status";

export interface DayJob {
  journeyId: string;
  ref: string;
  status: BookingStatus;
  kind: "arrival" | "departure" | "tailormade";
  /** Local wall-clock pickup (see lib/time.ts) */
  pickupAt: Date | null;
  transport: string | null;
  transportNumber: string | null;
  adults: number;
  children: number;
  infants: number;
  childSeat: boolean;
  /** Every optional extra, "2 x Child Seat (...)"; `seat` marks child, infant and booster seats */
  extras: { text: string; seat: boolean }[];
  vehicleName: string | null;
  leadName: string | null;
  leadPhone: string | null;
  assign: AssignModel;
}

export async function dayJobs(ymd: string): Promise<DayJob[]> {
  const start = new Date(`${ymd}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const rows = await db.journey.findMany({
    where: { pickupAt: { gte: start, lt: end }, booking: { status: { in: JOB_STATUSES } } },
    include: {
      booking: { select: { ...assignInclude.booking.select, leadName: true, leadPhone: true } },
    },
    orderBy: [{ pickupAt: "asc" }, { id: "asc" }],
  });
  return rows.map((j) => {
    const extras = Array.isArray(j.optionalExtrasJson) ? (j.optionalExtrasJson as { extra?: string; quantity?: number }[]) : [];
    return {
      journeyId: j.id,
      ref: j.booking.partnerRef,
      status: j.booking.status,
      kind: j.kind,
      pickupAt: j.pickupAt,
      transport: transportLine(j),
      transportNumber: transportNumber(j),
      adults: j.booking.adults,
      children: j.booking.children,
      infants: j.booking.infants,
      childSeat: hasChildSeat(j.optionalExtrasJson),
      extras: extras.map((e) => ({ text: `${e.quantity ?? 1} x ${e.extra ?? "Extra"}`, seat: hasChildSeat([e]) })),
      vehicleName: j.booking.vehicleName,
      leadName: j.booking.leadName,
      leadPhone: j.booking.leadPhone,
      assign: toAssignModel(j),
    };
  });
}

/** Drivers assigned on this job (one per vehicle row). */
export function driversAssigned(j: DayJob): number {
  return j.assign.current.filter((a) => a.driverId).length;
}

/** Needs a driver: fewer drivers than vehicles (a 3-vehicle job with 1 driver still needs two). */
export function isUnassigned(j: DayJob): boolean {
  return needsDriver(j.assign.unitType, j.assign.unitCount, driversAssigned(j));
}
