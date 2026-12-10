// Demo data for local and staging use. Run with `npm run db:seed` (idempotent; safe to repeat).
// Refuses NODE_ENV=production; for a walkthrough on the server use `npm run db:seed-demo` instead.
import "dotenv/config";
import { db } from "@/lib/db";
import { seedDemo } from "./demo-data";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed demo data with NODE_ENV=production (see npm run db:seed-demo)");
  process.exit(1);
}

seedDemo()
  .then((summary) => console.log(summary))
  .catch((err) => {
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
