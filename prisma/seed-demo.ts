// Load demo data for a client walkthrough, also on the production server. Run with `npm run db:seed-demo`
// (in production: `npm run db:seed-demo -- --confirm-demo`). Same data as `npm run db:seed`: demo
// drivers, vehicles and DEMO- bookings dated from today. Never creates or changes users.
// Refuses while HTX_API_KEY looks like a real key (anything but empty or "pending"), so demo bookings
// never sit next to a live HolidayTaxis connection. Remove everything with `npm run db:wipe-demo`.
import "dotenv/config";
import { db } from "@/lib/db";
import { demoSeedProblem } from "@/modules/demo/guard";
import { seedDemo } from "./demo-data";

const problem = demoSeedProblem({ nodeEnv: process.env.NODE_ENV, apiKey: process.env.HTX_API_KEY }, process.argv.slice(2));
if (problem) {
  console.error(`Refusing to load demo data: ${problem}`);
  process.exit(1);
}

seedDemo()
  .then((summary) => {
    console.log(summary);
    console.log('The top bar shows a "Demo data" chip until you run: npm run db:wipe-demo');
  })
  .catch((err) => {
    console.error("Demo seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
