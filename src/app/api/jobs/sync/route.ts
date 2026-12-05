import { runSync } from "@/connectors/holidaytaxis/sync";
import { runJobRoute } from "../respond";

/** Hourly HolidayTaxis last-action sync. Called by cron with the x-job-secret header. */
export async function POST(request: Request) {
  return runJobRoute(request, () => runSync());
}
