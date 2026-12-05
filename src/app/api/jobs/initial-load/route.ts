import { runInitialLoad } from "@/connectors/holidaytaxis/sync";
import { runJobRoute } from "../respond";

/** One-off load from HTX_CONTRACT_START in monthly windows. Needs the x-job-secret header. */
export async function POST(request: Request) {
  return runJobRoute(request, () => runInitialLoad());
}
