// Bookings waiting for a manual acknowledgement (PCON, PAMM, PCAN), for the Pending screen.
import { cache } from "react";
import type { BookingStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { BOOKING_TYPE_LABEL, dropoffPlace, JOURNEY_LABEL, pickupPlace, transportLine } from "./present";

export const PENDING: BookingStatus[] = ["PCON", "PAMM", "PCAN"];

export interface PendingJourney {
  kindLabel: string;
  pickupAt: Date | null;
  from: string;
  to: string;
  transport: string | null;
}

export interface PendingBooking {
  id: string;
  ref: string;
  status: "PCON" | "PAMM" | "PCAN";
  typeLabel: string;
  leadName: string | null;
  adults: number;
  children: number;
  infants: number;
  vehicleName: string | null;
  /** Earliest local pickup across journeys; null if none is set */
  firstPickupAt: Date | null;
  journeys: PendingJourney[];
  /** Names of drivers currently assigned (any journey) */
  drivers: string[];
  /** Stored payloads, newest first (amendments only; up to 10) */
  versions: { raw: unknown; capturedAt: Date }[];
}

export const listPending = cache(async (): Promise<PendingBooking[]> => {
  const rows = await db.booking.findMany({
    where: { status: { in: PENDING } },
    select: {
      id: true, partnerRef: true, status: true, bookingType: true, leadName: true,
      adults: true, children: true, infants: true, vehicleName: true,
      journeys: { orderBy: { pickupAt: "asc" } },
      allocations: { where: { deallocatedAt: null, driverId: { not: null } }, select: { driver: { select: { name: true } } } },
    },
  });

  const amended = rows.filter((r) => r.status === "PAMM").map((r) => r.id);
  const versions = amended.length
    ? await db.bookingVersion.findMany({
        where: { bookingId: { in: amended } },
        orderBy: { capturedAt: "desc" },
        select: { bookingId: true, rawJson: true, capturedAt: true },
      })
    : [];

  const list = rows.map((r): PendingBooking => {
    const journeys = r.journeys.map((j) => ({
      kindLabel: JOURNEY_LABEL[j.kind],
      pickupAt: j.pickupAt,
      from: pickupPlace(j),
      to: dropoffPlace(j),
      transport: transportLine(j),
    }));
    const times = r.journeys.map((j) => j.pickupAt).filter((d): d is Date => d !== null);
    return {
      id: r.id,
      ref: r.partnerRef,
      status: r.status as PendingBooking["status"],
      typeLabel: BOOKING_TYPE_LABEL[r.bookingType] ?? r.bookingType,
      leadName: r.leadName,
      adults: r.adults,
      children: r.children,
      infants: r.infants,
      vehicleName: r.vehicleName,
      firstPickupAt: times.length ? new Date(Math.min(...times.map((t) => t.getTime()))) : null,
      journeys,
      drivers: [...new Set(r.allocations.map((a) => a.driver?.name).filter((n): n is string => !!n))],
      versions: versions
        .filter((v) => v.bookingId === r.id)
        .slice(0, 10)
        .map((v) => ({ raw: v.rawJson, capturedAt: v.capturedAt })),
    };
  });

  // Soonest pickup first, so passed pickups lead; bookings without a time last.
  return list.sort((a, b) => (a.firstPickupAt?.getTime() ?? Infinity) - (b.firstPickupAt?.getTime() ?? Infinity));
});

/** True when the first local pickup is already before the local wall-clock `now`. */
export function pickupPassed(pickupAt: Date | null, now: Date): boolean {
  return pickupAt !== null && pickupAt.getTime() < now.getTime();
}

/**
 * True when a local pickup time is still ahead and within `hours` of the local wall-clock `now`.
 * A pickup that has already passed is not "within 24 h": see pickupPassed.
 */
export function travelsWithin(pickupAt: Date | null, now: Date, hours = 24): boolean {
  if (pickupAt === null) return false;
  const t = pickupAt.getTime();
  return t >= now.getTime() && t <= now.getTime() + hours * 60 * 60 * 1000;
}
