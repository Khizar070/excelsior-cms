import { isAuthorisedJobRequest } from "@/lib/job-auth";
import type { SyncOutcome } from "@/connectors/holidaytaxis/sync";

/** Shared handling for /api/jobs/* routes: secret check, lock conflict, error shape. */
export async function runJobRoute(request: Request, job: () => Promise<SyncOutcome>): Promise<Response> {
  if (!process.env.JOB_SECRET) {
    return Response.json({ error: "Job endpoints are disabled: JOB_SECRET is not set" }, { status: 503 });
  }
  if (!isAuthorisedJobRequest(request)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  try {
    const outcome = await job();
    if (outcome.status === "locked") {
      return Response.json({ error: "Another sync is already running" }, { status: 409 });
    }
    return Response.json(outcome, { status: outcome.status === "failed" ? 502 : 200 });
  } catch (err) {
    // No details in the response; refs-only server log.
    console.error("[jobs] run failed:", err instanceof Error ? err.message : "unknown error");
    return Response.json({ error: "Job failed to run" }, { status: 500 });
  }
}
