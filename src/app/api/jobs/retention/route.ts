import { runRetention } from "@/modules/bookings/retention";
import { runJobRoute } from "../respond";

/** Nightly retention: anonymise old passenger data, prune old versions and logs. Needs x-job-secret. */
export async function POST(request: Request) {
  return runJobRoute(request, () => runRetention());
}
