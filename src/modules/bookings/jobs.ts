// Journeys as "jobs" (one pickup each) for the dashboard and, later, the day sheet.
import type { BookingStatus, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { dropoffPlace, dropoffShort, hasChildSeat, JOURNEY_LABEL, pickupPlace, pickupShort, transportLine, transportNumber } from "./present";

/** Statuses that are (or will be) work for a driver. Cancellations are not jobs. */
export const JOB_STATUSES: BookingStatus[] = ["PCON", "ACON", "PAMM", "AAMM"];

export interface Job {
  journeyId: string;
  bookingId: string;
  ref: string;
  status: BookingStatus;
  kind: "arrival" | "departure" | "tailormade";
  kindLabel: string;
  /** Local travel time (wall-clock fields in UTC, see lib/time.ts) */
  pickupAt: Date | null;
  from: string;
  to: string;
  /** Compact route ends: gateway codes where the place is a gateway ("LHR") */
  fromShort: string;
  toShort: string;
  transport: string | null;
  transportNumber: string | null;
  adults: number;
  children: number;
  infants: number;
  childSeat: boolean;
  vehicleName: string | null;
  driverName: string | null;
}

const jobInclude = {
  booking: {
    select: {
      id: true, partnerRef: true, status: true, adults: true, children: true, infants: true, vehicleName: true,
      allocations: { where: { deallocatedAt: null }, select: { journeyId: true, driver: { select: { name: true } } } },
    },
  },
} satisfies Prisma.JourneyInclude;

type JourneyWithBooking = Prisma.JourneyGetPayload<{ include: typeof jobInclude }>;

export function toJob(j: JourneyWithBooking): Job {
  const b = j.booking;
  // An allocation belongs to this journey, or to the whole booking when it has no journey.
  const alloc = b.allocations.find((a) => a.journeyId === j.id && a.driver) ?? b.allocations.find((a) => a.journeyId === null && a.driver);
  return {
    journeyId: j.id,
    bookingId: b.id,
    ref: b.partnerRef,
    status: b.status,
    kind: j.kind,
    kindLabel: JOURNEY_LABEL[j.kind],
    pickupAt: j.pickupAt,
    from: pickupPlace(j),
    to: dropoffPlace(j),
    fromShort: pickupShort(j),
    toShort: dropoffShort(j),
    transport: transportLine(j),
    transportNumber: transportNumber(j),
    adults: b.adults,
    children: b.children,
    infants: b.infants,
    childSeat: hasChildSeat(j.optionalExtrasJson),
    vehicleName: b.vehicleName,
    driverName: alloc?.driver?.name ?? null,
  };
}

/** Jobs with a pickup on one local calendar day ("YYYY-MM-DD"), sorted by pickup time. */
export async function jobsOnDay(ymd: string): Promise<Job[]> {
  const start = new Date(`${ymd}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const rows = await db.journey.findMany({
    where: { pickupAt: { gte: start, lt: end }, booking: { status: { in: JOB_STATUSES } } },
    include: jobInclude,
    orderBy: { pickupAt: "asc" },
  });
  return rows.map(toJob);
}
