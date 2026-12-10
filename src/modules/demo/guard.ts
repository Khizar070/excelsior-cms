// Identity of the demo data and the rules for loading it. Shared by prisma/seed.ts,
// prisma/seed-demo.ts, prisma/wipe-demo.ts and the "Demo data" chip in the top bar.
// No database import here, so the rules are unit-tested without one.

/** Every demo booking ref starts with this. Real HolidayTaxis refs never do. */
export const DEMO_REF_PREFIX = "DEMO-";

/** Demo drivers have fixed ids with this prefix (real drivers get cuids). */
export const DEMO_DRIVER_ID_PREFIX = "demo-driver-";

/** Fictional plates of the demo vehicles (matched by registration, which is unique). */
export const DEMO_VEHICLE_REGISTRATIONS = ["LD24 XKE", "LB73 PRV", "LN22 HTX", "LG71 EXC"] as const;

export const CONFIRM_DEMO_FLAG = "--confirm-demo";

export function isDemoRef(ref: string | null | undefined): boolean {
  return !!ref && ref.startsWith(DEMO_REF_PREFIX);
}

/** Only an empty key or the placeholder "pending" counts as "not a real key". */
export function looksLikeRealApiKey(key: string | undefined): boolean {
  const k = (key ?? "").trim();
  return k !== "" && k.toLowerCase() !== "pending";
}

/**
 * Why `npm run db:seed-demo` must not run, or null when it may.
 * - A real-looking HTX_API_KEY always blocks it: demo bookings must never sit next to a live
 *   connection, where an accept or driver send would go to HolidayTaxis.
 * - With NODE_ENV=production it also needs the --confirm-demo flag.
 */
export function demoSeedProblem(env: { nodeEnv?: string; apiKey?: string }, argv: readonly string[]): string | null {
  if (looksLikeRealApiKey(env.apiKey)) {
    return 'HTX_API_KEY looks like a real key. Demo data is only allowed while it is empty or "pending".';
  }
  if (env.nodeEnv === "production" && !argv.includes(CONFIRM_DEMO_FLAG)) {
    return `NODE_ENV=production: run it as "npm run db:seed-demo -- ${CONFIRM_DEMO_FLAG}" to load demo data here.`;
  }
  return null;
}

/** The wipe goes ahead only on the exact word, typed in capitals. */
export function isDeleteConfirmed(answer: string | null | undefined): boolean {
  return (answer ?? "").trim() === "DELETE";
}
