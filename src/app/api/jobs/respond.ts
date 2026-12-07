import { isAuthorisedJobRequest } from "@/lib/job-auth";
import { checkAlerts } from "@/modules/alerts/alerts";

/** Any job result: "locked" means another run holds the lock, "failed" that the run failed. */
export interface JobOutcome {
  status: string;
}

/**
 * Shared handling for /api/jobs/* routes: secret check, lock conflict, error shape. Alerts are
 * checked after every call (also when locked or failed), so a stale or failing sync is reported
 * as long as any cron job still reaches the server.
 */
export async function runJobRoute(request: Request, job: () => Promise<JobOutcome>): Promise<Response> {
  if (!process.env.JOB_SECRET) {
    return Response.json({ error: "Job endpoints are disabled: JOB_SECRET is not set" }, { status: 503 });
  }
  if (!isAuthorisedJobRequest(request)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  try {
    const outcome = await job();
    const alerts = await checkAlerts();
    if (outcome.status === "locked") {
      return Response.json({ error: "Another run is already in progress", alerts }, { status: 409 });
    }
    return Response.json({ ...outcome, alerts }, { status: outcome.status === "failed" ? 502 : 200 });
  } catch (err) {
    // No details in the response; refs-only server log.
    console.error("[jobs] run failed:", err instanceof Error ? err.message : "unknown error");
    await checkAlerts();
    return Response.json({ error: "Job failed to run" }, { status: 500 });
  }
}
