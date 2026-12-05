import { cache } from "react";
import { db } from "@/lib/db";

/** Bookings waiting for a manual acknowledgement (PCON + PAMM + PCAN). Deduplicated per request. */
export const countPending = cache(async (): Promise<number> => {
  return db.booking.count({ where: { status: { in: ["PCON", "PAMM", "PCAN"] } } });
});
