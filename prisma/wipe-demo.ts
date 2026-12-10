// Remove all demo data before go-live. Run with `npm run db:wipe-demo` (any environment).
// Deletes every DEMO- booking (its journeys, versions, history events, notes and allocations go with
// it), the demo drivers and vehicles with all their assignments, and API call log rows for DEMO- refs.
// Lists what it will remove and asks you to type DELETE first. Never touches users or real bookings'
// data other than assignments to a demo driver or vehicle. Logs refs, ids and plates only.
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { db } from "@/lib/db";
import {
  DEMO_DRIVER_ID_PREFIX,
  DEMO_REF_PREFIX,
  DEMO_VEHICLE_REGISTRATIONS,
  isDeleteConfirmed,
} from "@/modules/demo/guard";

const bookingWhere = { partnerRef: { startsWith: DEMO_REF_PREFIX } };
const driverWhere = { id: { startsWith: DEMO_DRIVER_ID_PREFIX } };
const vehicleWhere = { registration: { in: [...DEMO_VEHICLE_REGISTRATIONS] } };
const apiCallWhere = { path: { contains: DEMO_REF_PREFIX } };

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

async function main() {
  const [bookings, drivers, vehicles] = await Promise.all([
    db.booking.findMany({ where: bookingWhere, select: { partnerRef: true }, orderBy: { partnerRef: "asc" } }),
    db.driver.findMany({ where: driverWhere, select: { id: true } }),
    db.vehicle.findMany({ where: vehicleWhere, select: { id: true, registration: true } }),
  ]);
  const driverIds = drivers.map((d) => d.id);
  const vehicleIds = vehicles.map((v) => v.id);
  const onDemoBooking = { booking: bookingWhere };
  const [journeys, versions, events, notes, allocations, fleetAllocationsElsewhere, apiCalls] = await Promise.all([
    db.journey.count({ where: onDemoBooking }),
    db.bookingVersion.count({ where: onDemoBooking }),
    db.bookingEvent.count({ where: onDemoBooking }),
    db.note.count({ where: onDemoBooking }),
    db.allocation.count({ where: onDemoBooking }),
    db.allocation.count({
      where: {
        NOT: onDemoBooking,
        OR: [{ driverId: { in: driverIds } }, { vehicleId: { in: vehicleIds } }],
      },
    }),
    db.apiCall.count({ where: apiCallWhere }),
  ]);

  if (bookings.length + drivers.length + vehicles.length + fleetAllocationsElsewhere + apiCalls === 0) {
    console.log("No demo data found. Nothing to remove.");
    return;
  }

  console.log("This removes:");
  console.log(`- ${bookings.length} DEMO- bookings${bookings.length ? `: ${bookings.map((b) => b.partnerRef).join(", ")}` : ""}`);
  console.log(`  with ${journeys} journeys, ${versions} versions, ${events} history events, ${notes} notes, ${allocations} assignments`);
  console.log(`- ${drivers.length} demo drivers${driverIds.length ? `: ${driverIds.join(", ")}` : ""}`);
  console.log(`- ${vehicles.length} demo vehicles${vehicles.length ? `: ${vehicles.map((v) => v.registration).join(", ")}` : ""}`);
  if (fleetAllocationsElsewhere > 0) {
    console.log(`- ${fleetAllocationsElsewhere} assignments of a demo driver or vehicle on bookings that are NOT demo bookings`);
  }
  console.log(`- ${apiCalls} API call log rows for DEMO- refs`);

  const answer = await ask('Type DELETE to continue: ');
  if (!isDeleteConfirmed(answer)) {
    console.log("Cancelled. Nothing was removed.");
    return;
  }

  const removed = await db.$transaction(async (tx) => {
    const fleetAllocations = await tx.allocation.deleteMany({
      where: { OR: [{ driverId: { in: driverIds } }, { vehicleId: { in: vehicleIds } }] },
    });
    const bookingRows = await tx.booking.deleteMany({ where: bookingWhere }); // cascades journeys, versions, events, notes, allocations
    const driverRows = await tx.driver.deleteMany({ where: { id: { in: driverIds } } });
    const vehicleRows = await tx.vehicle.deleteMany({ where: { id: { in: vehicleIds } } });
    const apiCallRows = await tx.apiCall.deleteMany({ where: apiCallWhere });
    return { fleetAllocations: fleetAllocations.count, bookings: bookingRows.count, drivers: driverRows.count, vehicles: vehicleRows.count, apiCalls: apiCallRows.count };
  });

  const left = await db.booking.count({ where: bookingWhere });
  console.log(
    `Removed ${removed.bookings} DEMO- bookings (with ${journeys} journeys, ${versions} versions, ${events} history events, ` +
      `${notes} notes), ${allocations + fleetAllocationsElsewhere} assignments, ${removed.drivers} demo drivers, ` +
      `${removed.vehicles} demo vehicles and ${removed.apiCalls} API call log rows.`,
  );
  console.log(left === 0 ? 'No DEMO- bookings left: the "Demo data" chip is gone after a page reload.' : `Warning: ${left} DEMO- bookings are still there.`);
}

main()
  .catch((err) => {
    console.error("Demo wipe failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
