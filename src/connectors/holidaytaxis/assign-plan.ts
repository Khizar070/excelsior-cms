// Plan for assigning drivers to one journey (docs/08-screens.md section 6, 02-holidaytaxis-api.md 2.10).
// Pure and client-safe: the assign dialog previews this plan and the server executes the same plan.
//
// Rules:
// - One row per vehicle (unitcount > 1 gives several rows). Each row is a driver plus an optional vehicle.
// - Unchanged row: nothing to do, unless "send" is chosen and HolidayTaxis has not confirmed it (never
//   sent, failed, or answered 202), then the same identifier is PUT again with the full record.
// - Changed row that HolidayTaxis holds: DELETE the old identifier first, then PUT a new identifier.
//   Changes to a driver HolidayTaxis holds must be sent, or the passenger would see the old driver.
// - Changed row that HolidayTaxis never stored: replaced locally, keeping its identifier.
// - All DELETEs run before any PUT.

import { nextIdentifier, type JourneyKindValue } from "./driver-events";

export interface CurrentAllocation {
  id: string;
  vehicleIdentifier: string;
  driverId: string | null;
  vehicleId: string | null;
  /** HolidayTaxis may hold this identifier (a PUT returned 200 or 202), so a change needs a DELETE */
  sent: boolean;
  /** HolidayTaxis answered 200 to the last PUT */
  confirmed: boolean;
}

export interface DesiredRow {
  /** The allocation this row edits, or null for a new row */
  allocationId: string | null;
  driverId: string | null;
  vehicleId: string | null;
}

export type PlanStep =
  | { op: "delete"; allocationId: string; vehicleIdentifier: string; remote: boolean; row: number }
  | {
      op: "put";
      /** Existing allocation sent again unchanged, or null when a new allocation row is created */
      allocationId: string | null;
      vehicleIdentifier: string;
      driverId: string;
      vehicleId: string | null;
      remote: boolean;
      row: number;
    };

export interface AssignPlan {
  steps: PlanStep[];
  problems: string[];
  /** True when nothing would change and nothing would be sent */
  empty: boolean;
}

export function planAssignment(input: {
  kind: JourneyKindValue;
  current: readonly CurrentAllocation[];
  rows: readonly DesiredRow[];
  /** Every identifier this booking has used, active or removed */
  usedIdentifiers: readonly string[];
  send: boolean;
}): AssignPlan {
  const { kind, current, rows, send } = input;
  const used = [...input.usedIdentifiers];
  const problems: string[] = [];
  const deletes: PlanStep[] = [];
  const puts: PlanStep[] = [];

  const referenced = new Set(rows.map((r) => r.allocationId).filter(Boolean));
  if (current.some((c) => !referenced.has(c.id)) || rows.some((r) => r.allocationId && !current.some((c) => c.id === r.allocationId))) {
    problems.push("The drivers on this journey changed since this window opened. Close it and try again.");
    return { steps: [], problems, empty: true };
  }

  const drivers = rows.map((r) => r.driverId).filter(Boolean);
  if (new Set(drivers).size !== drivers.length) problems.push("The same driver is chosen twice.");
  const vehicles = rows.map((r) => r.vehicleId).filter(Boolean);
  if (new Set(vehicles).size !== vehicles.length) problems.push("The same vehicle is chosen twice.");

  rows.forEach((row, i) => {
    const which = rows.length > 1 ? `vehicle ${i + 1}` : "this journey";
    const cur = row.allocationId ? current.find((c) => c.id === row.allocationId)! : null;

    if (!row.driverId) {
      if (row.vehicleId) problems.push(`Choose a driver for ${which}: HolidayTaxis needs a driver phone number.`);
      else if (cur) {
        if (cur.sent && !send) problems.push(`HolidayTaxis has the driver for ${which}, so removing it must be sent.`);
        deletes.push({ op: "delete", allocationId: cur.id, vehicleIdentifier: cur.vehicleIdentifier, remote: cur.sent, row: i });
      }
      return;
    }

    if (cur && cur.driverId === row.driverId && cur.vehicleId === row.vehicleId) {
      if (send && !cur.confirmed) {
        puts.push({ op: "put", allocationId: cur.id, vehicleIdentifier: cur.vehicleIdentifier, driverId: row.driverId, vehicleId: row.vehicleId, remote: true, row: i });
      }
      return;
    }

    let identifier: string;
    if (cur) {
      if (cur.sent && !send) problems.push(`HolidayTaxis has the driver for ${which}, so a change must be sent.`);
      deletes.push({ op: "delete", allocationId: cur.id, vehicleIdentifier: cur.vehicleIdentifier, remote: cur.sent, row: i });
      identifier = cur.sent ? nextIdentifier(kind, used) : cur.vehicleIdentifier;
    } else {
      identifier = nextIdentifier(kind, used);
    }
    used.push(identifier);
    puts.push({ op: "put", allocationId: null, vehicleIdentifier: identifier, driverId: row.driverId, vehicleId: row.vehicleId, remote: send, row: i });
  });

  const steps = [...deletes, ...puts];
  return { steps, problems, empty: steps.length === 0 };
}

/** How many vehicle rows a journey gets: unitcount for vehicle bookings, else one. */
export function vehicleSlots(unitType: string | null, unitCount: number | null, currentCount: number): number {
  const units = unitType === "vehicle" && unitCount && unitCount > 1 ? Math.min(unitCount, 10) : 1;
  return Math.max(units, currentCount, 1);
}
