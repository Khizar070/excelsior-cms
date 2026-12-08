import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { describeChanges, payloadStatus } from "@/connectors/holidaytaxis/changes";
import { requireUser } from "@/lib/auth/session";
import { formatPax, formatPaxTotal, formatTravel, formatVehicleName } from "@/lib/format";
import { wallClock } from "@/lib/time";
import { listPending, pickupPassed, travelsWithin, type PendingBooking } from "@/modules/bookings/pending";
import { PendingView, type PendingItem, type PendingTab } from "./pending-view";

export const metadata: Metadata = { title: "Pending · Excelsior" };

const TABS: PendingTab[] = ["new", "amended", "cancelled"];

export default function PendingPage({ searchParams }: PageProps<"/pending">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Pending</h1>
      <Suspense fallback={<PendingSkeleton />}>
        <Pending searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Changes since the last accepted version (falls back to the previous stored version). */
function changesFor(b: PendingBooking) {
  if (b.status !== "PAMM") return null;
  const [latest, ...older] = b.versions;
  if (!latest) return null;
  const base = older.find((v) => ["ACON", "AAMM"].includes(payloadStatus(v.raw) ?? "")) ?? older[0];
  return base ? describeChanges(base.raw, latest.raw) : null;
}

async function Pending({ searchParams }: { searchParams: PageProps<"/pending">["searchParams"] }) {
  await requireUser();
  const [sp, rows] = await Promise.all([searchParams, listPending()]);
  const requested = typeof sp.tab === "string" ? sp.tab : "";
  const nowLocal = wallClock(new Date(), "Europe/London");

  const items: PendingItem[] = rows.map((b) => ({
    id: b.id,
    ref: b.ref,
    status: b.status,
    typeLabel: b.typeLabel,
    leadName: b.leadName,
    pax: formatPaxTotal(b.adults, b.children, b.infants),
    paxDetail: formatPax(b.adults, b.children, b.infants),
    vehicleName: formatVehicleName(b.vehicleName),
    pickupLabel: b.firstPickupAt ? formatTravel(b.firstPickupAt) : "Time not set",
    urgent: travelsWithin(b.firstPickupAt, nowLocal),
    passed: pickupPassed(b.firstPickupAt, nowLocal),
    journeys: b.journeys.map((j) => ({
      kindLabel: j.kindLabel,
      pickupLabel: formatTravel(j.pickupAt),
      from: j.from,
      to: j.to,
      transport: j.transport,
    })),
    drivers: b.drivers,
    changes: changesFor(b),
  }));

  const initialTab = (TABS as string[]).includes(requested) ? (requested as PendingTab) : "new";
  return <PendingView items={items} initialTab={initialTab} />;
}

function PendingSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading pending bookings">
      <Skeleton className="h-10 w-full max-w-md rounded-lg" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-36 w-full rounded-xl md:h-20" />
      ))}
    </div>
  );
}
