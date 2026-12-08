import type { Metadata } from "next";
import { Suspense } from "react";
import { FleetListSkeleton } from "@/components/dispatch/fleet-skeleton";
import { requireUser } from "@/lib/auth/session";
import { listDrivers, parseActiveFilter } from "@/modules/dispatch/fleet";
import { DriversView } from "./drivers-view";

export const metadata: Metadata = { title: "Drivers · Excelsior" };

export default function DriversPage({ searchParams }: PageProps<"/drivers">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only text-2xl font-bold tracking-tight lg:not-sr-only">Drivers</h1>
      <Suspense fallback={<FleetListSkeleton label="Loading drivers" />}>
        <Drivers searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Drivers({ searchParams }: { searchParams: PageProps<"/drivers">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const show = parseActiveFilter(sp.show, "all");
  const rows = await listDrivers(q, show);
  return <DriversView rows={rows} q={q} show={show} filtered={!!q || show !== "all"} />;
}
