// Assign or remove drivers on one journey (manual admin action), executing the plan from assign-plan.ts.
// DELETEs run first; a failed DELETE stops everything after it, so HolidayTaxis never holds two drivers
// for one vehicle. A failed PUT keeps the allocation saved here (not sent) and reports the reason;
// a PUT with no answer at all is treated as possibly received (sent_at set, not confirmed).
// Every remote call is recorded in booking_events (allocation / deallocation) and on the allocation row.
// Events store ids, the identifier, driver name and plate: no passenger data.

import { db } from "@/lib/db";
import { acquireLock } from "@/lib/job-lock";
import { deleteDriverEvent, putDriverEvent, type HtxWriteResult } from "./actions";
import { planAssignment, type CurrentAllocation, type DesiredRow, type PlanStep } from "./assign-plan";
import { htx, type HtxClient } from "./client";
import { buildDriverEventBody, describeDriverEvent, isUnknownIdentifier } from "./driver-events";

export interface AssignInput {
  bookingId: string;
  journeyId: string;
  rows: DesiredRow[];
  send: boolean;
  userId: string;
}

export interface StepOutcome {
  vehicleIdentifier: string;
  op: "delete" | "put";
  remote: boolean;
  ok: boolean;
  httpStatus: number | null;
  message: string;
}

export type AssignResult =
  | { ok: true; message: string; warning: string | null; outcomes: StepOutcome[] }
  | { ok: false; message: string; outcomes: StepOutcome[] };

const CANCELLED = ["PCAN", "ACAN"];

function jsonResult(r: HtxWriteResult) {
  return { ok: r.ok, httpStatus: r.httpStatus, category: r.category, errors: r.errors, warnings: r.warnings };
}

export async function loadJourneyAllocations(journeyId: string) {
  const rows = await db.allocation.findMany({
    where: { journeyId, deallocatedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      vehicleIdentifier: true,
      driverId: true,
      vehicleId: true,
      sentAt: true,
      httpStatus: true,
      driver: { select: { updatedAt: true } },
      vehicle: { select: { updatedAt: true } },
    },
  });
  return rows.map(
    (a): CurrentAllocation => ({
      id: a.id,
      vehicleIdentifier: a.vehicleIdentifier,
      driverId: a.driverId,
      vehicleId: a.vehicleId,
      sent: !!a.sentAt,
      confirmed: isConfirmed(a),
    }),
  );
}

/**
 * HolidayTaxis answered 200 and has the current details: the driver and vehicle were not edited
 * after the send. Otherwise "Save and send" sends the full record again.
 */
export function isConfirmed(a: {
  sentAt: Date | null;
  httpStatus: number | null;
  driver: { updatedAt: Date } | null;
  vehicle: { updatedAt: Date } | null;
}): boolean {
  if (!a.sentAt || a.httpStatus !== 200) return false;
  return (!a.driver || a.driver.updatedAt <= a.sentAt) && (!a.vehicle || a.vehicle.updatedAt <= a.sentAt);
}

export async function usedIdentifiers(bookingId: string): Promise<string[]> {
  const rows = await db.allocation.findMany({ where: { bookingId }, select: { vehicleIdentifier: true } });
  return rows.map((r) => r.vehicleIdentifier);
}

const CLAIM_TTL_MS = 2 * 60 * 1000;
/** Each vehicle can need a DELETE and a PUT, one after the other, so large bookings hold the claim longer. */
const CLAIM_TTL_PER_ROW_MS = 20 * 1000;

/**
 * Assign, change or remove drivers on one journey. Runs under a short per-booking claim (a lock row
 * in `settings`), because identifiers are numbered per booking: two tabs saving at once would
 * otherwise plan from the same state and could both PUT the same new identifier.
 */
export async function assignJourney(input: AssignInput, client?: HtxClient): Promise<AssignResult> {
  const journey = await db.journey.findUnique({
    where: { id: input.journeyId },
    select: { id: true, kind: true, bookingId: true, booking: { select: { id: true, partnerRef: true, status: true } } },
  });
  if (!journey || journey.bookingId !== input.bookingId) {
    return { ok: false, message: "This journey no longer exists. Refresh the page.", outcomes: [] };
  }
  const claim = await acquireLock(`assign:${journey.bookingId}`, "assign-driver", Math.max(CLAIM_TTL_MS, input.rows.length * CLAIM_TTL_PER_ROW_MS));
  if (!claim) {
    return {
      ok: false,
      message: "Another driver change on this booking is being saved right now. Wait a moment, refresh and check before trying again.",
      outcomes: [],
    };
  }
  try {
    return await runAssignment(input, journey, client);
  } finally {
    await claim.release().catch(() => {});
  }
}

type JourneyRow = { id: string; kind: "arrival" | "departure" | "tailormade"; bookingId: string; booking: { partnerRef: string; status: string } };

async function runAssignment(input: AssignInput, journey: JourneyRow, client?: HtxClient): Promise<AssignResult> {
  const ref = journey.booking.partnerRef;

  // Planned inside the claim, so it sees what any earlier save left behind.
  const plan = planAssignment({
    kind: journey.kind,
    current: await loadJourneyAllocations(journey.id),
    rows: input.rows,
    usedIdentifiers: await usedIdentifiers(journey.bookingId),
    send: input.send,
  });
  if (plan.problems.length) return { ok: false, message: plan.problems.join(" "), outcomes: [] };
  if (plan.empty) return { ok: true, message: "Nothing changed.", warning: null, outcomes: [] };

  const puts = plan.steps.filter((s): s is Extract<PlanStep, { op: "put" }> => s.op === "put");
  if (puts.length && CANCELLED.includes(journey.booking.status)) {
    return { ok: false, message: `Booking ${ref} is cancelled, so no driver can be assigned.`, outcomes: [] };
  }

  // Drivers and vehicles for the PUTs: must exist and be active.
  const driverIds = [...new Set(puts.map((s) => s.driverId))];
  const vehicleIds = [...new Set(puts.flatMap((s) => (s.vehicleId ? [s.vehicleId] : [])))];
  const [drivers, vehicles] = await Promise.all([
    db.driver.findMany({ where: { id: { in: driverIds } } }),
    db.vehicle.findMany({ where: { id: { in: vehicleIds } } }),
  ]);
  for (const s of puts) {
    const d = drivers.find((x) => x.id === s.driverId);
    if (!d) return { ok: false, message: "A chosen driver no longer exists. Refresh and choose again.", outcomes: [] };
    if (!d.active) return { ok: false, message: `${d.name} is inactive. Reactivate the driver first.`, outcomes: [] };
    const v = s.vehicleId ? vehicles.find((x) => x.id === s.vehicleId) : null;
    if (s.vehicleId && !v) return { ok: false, message: "A chosen vehicle no longer exists. Refresh and choose again.", outcomes: [] };
    if (v && !v.active) return { ok: false, message: `Vehicle ${v.registration} is inactive. Reactivate it first.`, outcomes: [] };
  }

  let http: HtxClient | null = null;
  if (plan.steps.some((s) => s.remote)) {
    try {
      http = client ?? htx();
    } catch {
      return { ok: false, message: "The HolidayTaxis connection is not configured on the server. Nothing was sent or saved.", outcomes: [] };
    }
  }

  const outcomes: StepOutcome[] = [];
  const kind = journey.kind;

  // ── DELETEs first ──
  for (const s of plan.steps) {
    if (s.op !== "delete") continue;
    let result: HtxWriteResult | null = null;
    if (s.remote && http) {
      result = await deleteDriverEvent(ref, s.vehicleIdentifier, http);
      // HolidayTaxis never stored it: nothing to remove there, so it is safe to carry on.
      const gone = result.ok || isUnknownIdentifier(result);
      if (!gone) {
        await db.bookingEvent.create({
          data: {
            bookingId: journey.bookingId,
            type: "deallocation",
            userId: input.userId,
            payload: { journey: kind, vehicleIdentifier: s.vehicleIdentifier },
            result: jsonResult(result),
          },
        });
        const message = describeDriverEvent(result, "remove the driver");
        // Earlier removals in this change already happened and are not undone.
        const removed = outcomes.filter((o) => o.op === "delete" && o.ok).map((o) => o.vehicleIdentifier);
        outcomes.push({ vehicleIdentifier: s.vehicleIdentifier, op: "delete", remote: true, ok: false, httpStatus: result.httpStatus, message });
        const tail = removed.length
          ? ` Already removed before this failed: ${removed.join(", ")}, so ${removed.length === 1 ? "that vehicle has" : "those vehicles have"} no driver now. No new driver was sent; ${s.vehicleIdentifier} keeps its current driver.`
          : " No new driver was sent; the current one stays assigned.";
        return { ok: false, message: `${message}${tail}`, outcomes };
      }
    }
    await db.$transaction([
      db.allocation.update({
        where: { id: s.allocationId },
        data: { deallocatedAt: new Date(), ...(result ? { httpStatus: result.httpStatus, responseJson: jsonResult(result) } : {}) },
      }),
      db.bookingEvent.create({
        data: {
          bookingId: journey.bookingId,
          type: "deallocation",
          userId: input.userId,
          payload: { journey: kind, vehicleIdentifier: s.vehicleIdentifier, sentToPartner: !!result },
          result: result ? jsonResult(result) : { ok: true, localOnly: true },
        },
      }),
    ]);
    outcomes.push({
      vehicleIdentifier: s.vehicleIdentifier,
      op: "delete",
      remote: !!result,
      ok: true,
      httpStatus: result?.httpStatus ?? null,
      message: result ? "Removed at HolidayTaxis." : "Removed.",
    });
  }

  // ── then PUTs ──
  for (const s of puts) {
    const driver = drivers.find((d) => d.id === s.driverId)!;
    const vehicle = s.vehicleId ? (vehicles.find((v) => v.id === s.vehicleId) ?? null) : null;
    const contactMethods = Array.isArray(driver.contactMethods) ? (driver.contactMethods as string[]) : [];

    const allocation = s.allocationId
      ? await db.allocation.findUniqueOrThrow({ where: { id: s.allocationId }, select: { id: true } })
      : await db.allocation.create({
          data: {
            bookingId: journey.bookingId,
            journeyId: journey.id,
            vehicleIdentifier: s.vehicleIdentifier,
            driverId: driver.id,
            vehicleId: vehicle?.id ?? null,
          },
          select: { id: true },
        });

    const summary = { journey: kind, vehicleIdentifier: s.vehicleIdentifier, driverId: driver.id, driverName: driver.name, vehicleId: vehicle?.id ?? null, registration: vehicle?.registration ?? null };

    if (!s.remote || !http) {
      await db.bookingEvent.create({
        data: { bookingId: journey.bookingId, type: "allocation", userId: input.userId, payload: { ...summary, sentToPartner: false }, result: { ok: true, localOnly: true } },
      });
      outcomes.push({ vehicleIdentifier: s.vehicleIdentifier, op: "put", remote: false, ok: true, httpStatus: null, message: "Saved, not sent." });
      continue;
    }

    const body = buildDriverEventBody({ ...driver, contactMethods }, vehicle);
    const result = await putDriverEvent(ref, s.vehicleIdentifier, body, http);
    // sentAt marks that HolidayTaxis may hold this identifier: 200, 202, or no answer at all (the
    // request may have arrived), so a later change DELETEs it first. Only a 200 counts as confirmed.
    const mayHold = result.ok || maybeReceived(result);
    await db.$transaction([
      db.allocation.update({
        where: { id: allocation.id },
        data: { httpStatus: result.httpStatus, responseJson: jsonResult(result), ...(mayHold ? { sentAt: new Date() } : {}) },
      }),
      db.bookingEvent.create({
        data: { bookingId: journey.bookingId, type: "allocation", userId: input.userId, payload: { ...summary, sentToPartner: true }, result: jsonResult(result) },
      }),
    ]);
    outcomes.push({
      vehicleIdentifier: s.vehicleIdentifier,
      op: "put",
      remote: true,
      ok: result.ok,
      httpStatus: result.httpStatus,
      message: describeDriverEvent(result, "send the driver"),
    });
  }

  const failed = outcomes.filter((o) => !o.ok);
  if (failed.length) {
    const unknown = failed.some((f) => f.httpStatus === null);
    return {
      ok: false,
      message: `${failed.map((f) => f.message).join(" ")} ${
        unknown ? "The driver is saved here; send again to make sure HolidayTaxis has it." : "The driver is saved here but HolidayTaxis does not have it."
      }`,
      outcomes,
    };
  }
  const later = outcomes.find((o) => o.op === "put" && o.httpStatus === 202);
  const sent = outcomes.some((o) => o.remote);
  const removedOnly = outcomes.every((o) => o.op === "delete");
  const message = removedOnly
    ? `Driver removed from ${ref}${sent ? " and from HolidayTaxis" : ""}.`
    : `Driver assigned on ${ref}${sent ? " and sent to HolidayTaxis" : " (not sent to HolidayTaxis)"}.`;
  return { ok: true, message, warning: later ? later.message : null, outcomes };
}

/** No HTTP answer (network error or timeout): the request may still have reached HolidayTaxis. */
function maybeReceived(r: HtxWriteResult): boolean {
  return r.httpStatus === null && r.category === "network";
}
