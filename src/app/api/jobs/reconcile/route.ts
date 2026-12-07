import { runReconcile } from "@/connectors/holidaytaxis/sync";
import { runJobRoute } from "../respond";

/** Daily reconciliation: arrivals, departures and tailormade for the next 72 hours. Needs x-job-secret. */
export async function POST(request: Request) {
  return runJobRoute(request, () => runReconcile());
}
