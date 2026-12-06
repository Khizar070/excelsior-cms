import type { Metadata } from "next";
import { Suspense } from "react";
import { FleetListSkeleton } from "@/components/dispatch/fleet-skeleton";
import { requireUser } from "@/lib/auth/session";
import { listVehicles, parseActiveFilter } from "@/modules/dispatch/fleet";
import { VehiclesView } from "./vehicles-view";

export const metadata: Metadata = { title: "Vehicles · Excelsior" };

export default function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Vehicles</h1>
      <Suspense fallback={<FleetListSkeleton label="Loading vehicles" />}>
        <Vehicles searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Vehicles({ searchParams }: { searchParams: PageProps<"/vehicles">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const show = parseActiveFilter(sp.show);
  const rows = await listVehicles(q, show);
  return <VehiclesView rows={rows} q={q} show={show} filtered={!!q || show !== "active"} />;
}
