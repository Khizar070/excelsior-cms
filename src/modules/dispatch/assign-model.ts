// What the assign-driver dialog needs for one journey (docs/08-screens.md section 6). Plain data only.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatTravel } from "@/lib/format";
import { dropoffPlace, JOURNEY_LABEL, pickupPlace } from "@/modules/bookings/present";

export const assignInclude = {
  booking: {
    select: {
      id: true,
      partnerRef: true,
      status: true,
      unitType: true,
      unitCount: true,
      vehicleName: true,
      adults: true,
      children: true,
      infants: true,
      allocations: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          journeyId: true,
          vehicleIdentifier: true,
          driverId: true,
          vehicleId: true,
          sentAt: true,
          httpStatus: true,
          deallocatedAt: true,
          driver: { select: { name: true, phoneE164: true, updatedAt: true } },
          vehicle: { select: { registration: true, make: true, model: true, updatedAt: true } },
        },
      },
    },
  },
} satisfies Prisma.JourneyInclude;

export type JourneyForAssign = Prisma.JourneyGetPayload<{ include: typeof assignInclude }>;

export interface AssignAllocation {
  id: string;
  vehicleIdentifier: string;
  driverId: string | null;
  vehicleId: string | null;
  driverName: string | null;
  driverPhone: string | null;
  registration: string | null;
  /** HolidayTaxis may hold it (200 or 202) */
  sent: boolean;
  /** HolidayTaxis answered 200 and the driver and vehicle were not edited since */
  confirmed: boolean;
  /** Last HTTP status from HolidayTaxis, null when never sent */
  httpStatus: number | null;
}

export interface AssignModel {
  bookingId: string;
  ref: string;
  status: string;
  journeyId: string;
  kind: "arrival" | "departure" | "tailormade";
  kindLabel: string;
  pickupLabel: string;
  from: string;
  to: string;
  vehicleName: string | null;
  unitType: string | null;
  unitCount: number | null;
  pax: number;
  current: AssignAllocation[];
  usedIdentifiers: string[];
}

export function toAssignModel(j: JourneyForAssign): AssignModel {
  const b = j.booking;
  return {
    bookingId: b.id,
    ref: b.partnerRef,
    status: b.status,
    journeyId: j.id,
    kind: j.kind,
    kindLabel: JOURNEY_LABEL[j.kind],
    pickupLabel: formatTravel(j.pickupAt),
    from: pickupPlace(j),
    to: dropoffPlace(j),
    vehicleName: b.vehicleName,
    unitType: b.unitType,
    unitCount: b.unitCount,
    pax: b.adults + b.children + b.infants,
    current: b.allocations
      .filter((a) => a.journeyId === j.id && !a.deallocatedAt)
      .map((a) => ({
        id: a.id,
        vehicleIdentifier: a.vehicleIdentifier,
        driverId: a.driverId,
        vehicleId: a.vehicleId,
        driverName: a.driver?.name ?? null,
        driverPhone: a.driver?.phoneE164 ?? null,
        registration: a.vehicle?.registration ?? null,
        sent: !!a.sentAt,
        confirmed:
          !!a.sentAt &&
          a.httpStatus === 200 &&
          (!a.driver || a.driver.updatedAt <= a.sentAt) &&
          (!a.vehicle || a.vehicle.updatedAt <= a.sentAt),
        httpStatus: a.httpStatus,
      })),
    usedIdentifiers: b.allocations.map((a) => a.vehicleIdentifier),
  };
}

/** Assign models for every journey of one booking, in pickup order. */
export async function journeyAssignModels(bookingId: string): Promise<AssignModel[]> {
  const journeys = await db.journey.findMany({
    where: { bookingId },
    include: assignInclude,
    orderBy: [{ pickupAt: "asc" }, { kind: "asc" }],
  });
  return journeys.map(toAssignModel);
}
