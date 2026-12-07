// Run a background job from the command line instead of over HTTP:
//   npm run job -- sync | initial-load | reconcile | retention | alerts
//   npm run job:initial-load
// For Hostinger: the initial load can take longer than the web proxy allows, so run it over SSH
// (or as a one-off cron command) with this script. Same code, same DB lock and sync_runs record
// as the /api/jobs/* routes. Reads env vars from the process (hPanel) or a local .env file.
// Prints counts, refs and error categories only, never passenger data.
import "dotenv/config";
import { runInitialLoad, runReconcile, runSync } from "@/connectors/holidaytaxis/sync";
import { db } from "@/lib/db";
import { checkAlerts } from "@/modules/alerts/alerts";
import { runRetention } from "@/modules/bookings/retention";

const JOBS = {
  sync: runSync,
  "initial-load": runInitialLoad,
  reconcile: runReconcile,
  retention: () => runRetention(),
  alerts: async () => ({ status: "success" as const }),
} as const;

type JobName = keyof typeof JOBS;

async function main(): Promise<number> {
  const name = process.argv[2] as JobName | undefined;
  if (!name || !(name in JOBS)) {
    console.error(`Usage: npm run job -- <${Object.keys(JOBS).join(" | ")}>`);
    return 2;
  }

  const started = Date.now();
  console.log(`[job ${name}] started`);
  const outcome = await JOBS[name]();
  const alerts = await checkAlerts();
  console.log(JSON.stringify({ job: name, seconds: Math.round((Date.now() - started) / 1000), ...outcome, alerts }, null, 2));

  if (outcome.status === "locked") {
    console.error(`[job ${name}] another run holds the lock; nothing done`);
    return 3;
  }
  return outcome.status === "failed" ? 1 : 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    console.error("[job] failed:", err instanceof Error ? err.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
