// Bookings list: search, filters, sort by first pickup, 50 per page (docs/08-screens.md section 4).
import type { BookingStatus, BookingType, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { BOOKING_TYPE_LABEL, dropoffPlace, pickupPlace } from "./present";

export const PAGE_SIZE = 50;

export interface BookingFilters {
  q: string;
  /** "YYYY-MM-DD" local pickup dates, inclusive; null = open */
  from: string | null;
  to: string | null;
  status: BookingStatus | "pending" | null;
  type: BookingType | null;
  gateway: string | null;
  driver: "yes" | "no" | null;
  openQuery: boolean;
  sort: "asc" | "desc";
  page: number;
}

export interface BookingRow {
  id: string;
  ref: string;
  status: BookingStatus;
  typeLabel: string;
  firstPickupAt: Date | null;
  from: string;
  to: string;
  journeys: number;
  adults: number;
  children: number;
  infants: number;
  vehicleName: string | null;
  leadName: string | null;
  driverName: string | null;
  hasOpenQuery: boolean;
}

function where(f: BookingFilters): Prisma.BookingWhereInput {
  const and: Prisma.BookingWhereInput[] = [];
  const q = f.q.trim();
  if (q) {
    and.push({
      OR: [
        { partnerRef: { contains: q } },
        { bookingReference: { contains: q } },
        { orderRef: { contains: q } },
        { leadName: { contains: q } },
        { journeys: { some: { OR: [{ pickupFlightNumber: { contains: q.replace(/\s+/g, "") } }, { dropoffFlightNumber: { contains: q.replace(/\s+/g, "") } }] } } },
      ],
    });
  }
  if (f.from || f.to) {
    const range: Prisma.DateTimeNullableFilter = {};
    if (f.from) range.gte = new Date(`${f.from}T00:00:00Z`);
    if (f.to) range.lt = new Date(new Date(`${f.to}T00:00:00Z`).getTime() + 86_400_000);
    // Any journey in the range (a return transfer matches on either leg).
    and.push({ journeys: { some: { pickupAt: range } } });
  }
  if (f.status === "pending") and.push({ status: { in: ["PCON", "PAMM", "PCAN"] } });
  else if (f.status) and.push({ status: f.status });
  if (f.type) and.push({ bookingType: f.type });
  if (f.gateway) {
    and.push({ journeys: { some: { OR: [{ pickupGatewayCode: f.gateway }, { dropoffGatewayCode: f.gateway }] } } });
  }
  const assigned: Prisma.AllocationWhereInput = { deallocatedAt: null, driverId: { not: null } };
  if (f.driver === "yes") and.push({ allocations: { some: assigned } });
  if (f.driver === "no") and.push({ allocations: { none: assigned } });
  if (f.openQuery) and.push({ hasOpenQuery: true });
  return and.length ? { AND: and } : {};
}

export async function searchBookings(f: BookingFilters): Promise<{ rows: BookingRow[]; total: number }> {
  const w = where(f);
  const [total, rows] = await Promise.all([
    db.booking.count({ where: w }),
    db.booking.findMany({
      where: w,
      orderBy: [{ firstPickupAt: { sort: f.sort, nulls: "last" } }, { partnerRef: "asc" }],
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, partnerRef: true, status: true, bookingType: true, firstPickupAt: true,
        adults: true, children: true, infants: true, vehicleName: true, leadName: true, hasOpenQuery: true,
        journeys: { orderBy: { pickupAt: "asc" } },
        allocations: { where: { deallocatedAt: null, driverId: { not: null } }, select: { driver: { select: { name: true } } }, take: 1 },
      },
    }),
  ]);
  return {
    total,
    rows: rows.map((r) => {
      const first = r.journeys[0];
      return {
        id: r.id,
        ref: r.partnerRef,
        status: r.status,
        typeLabel: BOOKING_TYPE_LABEL[r.bookingType] ?? r.bookingType,
        firstPickupAt: r.firstPickupAt,
        from: first ? pickupPlace(first) : "No journey",
        to: first ? dropoffPlace(first) : "",
        journeys: r.journeys.length,
        adults: r.adults,
        children: r.children,
        infants: r.infants,
        vehicleName: r.vehicleName,
        leadName: r.leadName,
        driverName: r.allocations[0]?.driver?.name ?? null,
        hasOpenQuery: r.hasOpenQuery,
      };
    }),
  };
}

/** Airports, ports and stations that appear on bookings, for the gateway filter. */
export async function listGateways(): Promise<{ code: string; name: string }[]> {
  const [pick, drop] = await Promise.all([
    db.journey.findMany({
      where: { pickupGatewayCode: { not: null }, NOT: { pickupGatewayType: "Resort" } },
      distinct: ["pickupGatewayCode"],
      select: { pickupGatewayCode: true, pickupGatewayName: true },
    }),
    db.journey.findMany({
      where: { dropoffGatewayCode: { not: null }, NOT: { dropoffGatewayType: "Resort" } },
      distinct: ["dropoffGatewayCode"],
      select: { dropoffGatewayCode: true, dropoffGatewayName: true },
    }),
  ]);
  const map = new Map<string, string>();
  for (const p of pick) if (p.pickupGatewayCode) map.set(p.pickupGatewayCode, p.pickupGatewayName ?? p.pickupGatewayCode);
  for (const d of drop) if (d.dropoffGatewayCode) map.set(d.dropoffGatewayCode, d.dropoffGatewayName ?? d.dropoffGatewayCode);
  return [...map].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}
