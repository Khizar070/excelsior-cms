"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assignJourney, type AssignResult } from "@/connectors/holidaytaxis/allocate";
import { getActionUser } from "@/lib/auth/session";
import { UNAUTHORISED, type Unauthorised } from "@/lib/auth/unauthorised";
import {
  deleteDriver,
  deleteVehicle,
  saveDriver,
  saveVehicle,
  setDriverActive,
  setVehicleActive,
  type FleetResult,
} from "@/modules/dispatch/fleet";
import type { DriverFormValues, VehicleFormValues } from "@/modules/dispatch/schemas";

const id = z.string().min(1).max(40);
const FAILED = "Something went wrong on the server. Refresh and check before trying again.";

// ───────────────────────── Assign driver ─────────────────────────

const Assign = z.object({
  bookingId: id,
  journeyId: id,
  send: z.boolean(),
  rows: z
    .array(z.object({ allocationId: id.nullable(), driverId: id.nullable(), vehicleId: id.nullable() }))
    .min(1), // no maximum: one row per vehicle unit, however many the booking has
});

/** Assign, change or remove drivers on one journey. "send" decides whether HolidayTaxis is told. Manual action. */
export async function assignDriverAction(raw: z.input<typeof Assign>): Promise<AssignResult | Unauthorised> {
  const user = await getActionUser();
  if (!user) return UNAUTHORISED;
  const p = Assign.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request.", outcomes: [] };
  try {
    const r = await assignJourney({ ...p.data, userId: user.id });
    revalidatePath("/", "layout");
    return r;
  } catch {
    return { ok: false, message: FAILED, outcomes: [] };
  }
}

// ───────────────────────── Drivers and vehicles ─────────────────────────

const Save = z.object({ id: id.nullable(), values: z.record(z.string(), z.unknown()) });

async function guarded(fn: () => Promise<FleetResult>): Promise<FleetResult | Unauthorised> {
  if (!(await getActionUser())) return UNAUTHORISED;
  try {
    const r = await fn();
    if (r.ok) revalidatePath("/", "layout");
    return r;
  } catch {
    return { ok: false, message: FAILED };
  }
}

export async function saveDriverAction(raw: { id: string | null; values: DriverFormValues }): Promise<FleetResult | Unauthorised> {
  const p = Save.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => saveDriver(p.data.id, p.data.values as DriverFormValues));
}

export async function saveVehicleAction(raw: { id: string | null; values: VehicleFormValues }): Promise<FleetResult | Unauthorised> {
  const p = Save.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => saveVehicle(p.data.id, p.data.values as VehicleFormValues));
}

const Toggle = z.object({ id, active: z.boolean() });

export async function setDriverActiveAction(raw: z.input<typeof Toggle>): Promise<FleetResult | Unauthorised> {
  const p = Toggle.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => setDriverActive(p.data.id, p.data.active));
}

export async function setVehicleActiveAction(raw: z.input<typeof Toggle>): Promise<FleetResult | Unauthorised> {
  const p = Toggle.safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => setVehicleActive(p.data.id, p.data.active));
}

export async function deleteDriverAction(raw: { id: string }): Promise<FleetResult | Unauthorised> {
  const p = z.object({ id }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => deleteDriver(p.data.id));
}

export async function deleteVehicleAction(raw: { id: string }): Promise<FleetResult | Unauthorised> {
  const p = z.object({ id }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Invalid request." };
  return guarded(() => deleteVehicle(p.data.id));
}
