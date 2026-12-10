import { cache } from "react";
import { db } from "@/lib/db";
import { DEMO_REF_PREFIX } from "./guard";

/** True while any DEMO- booking exists (shows the "Demo data" chip). Deduplicated per request. */
export const hasDemoData = cache(async (): Promise<boolean> => {
  const row = await db.booking.findFirst({ where: { partnerRef: { startsWith: DEMO_REF_PREFIX } }, select: { id: true } });
  return row !== null;
});
