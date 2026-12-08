import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/session";
import { formatPax, formatPaxTotal, formatTravel, formatVehicleName } from "@/lib/format";
import { listGateways, PAGE_SIZE, searchBookings } from "@/modules/bookings/search";
import { BookingsFilters } from "./filters";
import { parseFilters } from "./params";
import { BookingsResults, type BookingListItem } from "./results";

export const metadata: Metadata = { title: "Bookings · Excelsior" };

export default function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Bookings</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Bookings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Bookings({ searchParams }: { searchParams: PageProps<"/bookings">["searchParams"] }) {
  await requireUser();
  const f = parseFilters(await searchParams);
  const [{ rows, total }, gateways] = await Promise.all([searchBookings(f), listGateways()]);

  const items: BookingListItem[] = rows.map((r) => ({
    id: r.id,
    ref: r.ref,
    status: r.status,
    typeLabel: r.typeLabel,
    pickupLabel: formatTravel(r.firstPickupAt),
    from: r.from,
    to: r.to,
    extraJourneys: Math.max(0, r.journeys - 1),
    pax: formatPaxTotal(r.adults, r.children, r.infants),
    paxDetail: formatPax(r.adults, r.children, r.infants),
    vehicleName: formatVehicleName(r.vehicleName),
    leadName: r.leadName,
    driverName: r.driverName,
    hasOpenQuery: r.hasOpenQuery,
  }));

  return (
    <>
      <BookingsFilters filters={f} gateways={gateways} />
      <BookingsResults
        items={items}
        total={total}
        page={f.page}
        pageCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        sort={f.sort}
        filtered={!!(f.q || f.from || f.to || f.status || f.type || f.gateway || f.driver || f.openQuery)}
      />
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading bookings">
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="hidden h-10 w-full rounded-lg lg:block" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-28 w-full rounded-xl md:h-12" />
      ))}
    </div>
  );
}
