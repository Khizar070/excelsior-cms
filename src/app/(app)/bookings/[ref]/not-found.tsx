import { SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function BookingNotFound() {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
      <SearchX className="size-6 text-muted-foreground" aria-hidden />
      <h1 className="text-lg font-bold">Booking not found</h1>
      <p className="text-sm text-muted-foreground">
        No booking with this ref has been synced. It may be outside the sync window, or the ref may be mistyped.
      </p>
      <Button asChild variant="outline" className="min-h-11">
        <Link href="/bookings">Search bookings</Link>
      </Button>
    </div>
  );
}
