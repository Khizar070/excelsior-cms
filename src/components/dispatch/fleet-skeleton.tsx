import { Skeleton } from "@/components/ui/skeleton";

export function FleetListSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label={label}>
      <Skeleton className="h-11 w-full rounded-lg lg:h-9" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-xl md:h-12" />
      ))}
    </div>
  );
}
