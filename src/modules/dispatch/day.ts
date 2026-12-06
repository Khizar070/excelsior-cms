// Day sheet (docs/08-screens.md section 7): every job with a pickup on one local day.
import type { BookingStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { JOB_STATUSES } from "@/modules/bookings/jobs";
import { hasChildSeat, transportLine, transportNumber } from "@/modules/bookings/present";
import { assignInclude, toAssignModel, type AssignModel } from "./assign-model";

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
  extras: string[];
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
      extras: extras.map((e) => `${e.quantity ?? 1} x ${e.extra ?? "Extra"}`),
      vehicleName: j.booking.vehicleName,
      leadName: j.booking.leadName,
      leadPhone: j.booking.leadPhone,
      assign: toAssignModel(j),
    };
  });
}

export function isUnassigned(j: DayJob): boolean {
  return !j.assign.current.some((a) => a.driverId);
}
