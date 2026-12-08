// Drivers and vehicles (docs/08-screens.md section 8). Records with allocations are deactivated,
// never deleted, so the history of who drove what stays intact.
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { phoneSearchDigits } from "./phone";
import { driverFormSchema, vehicleFormSchema, type DriverFormValues, type VehicleFormValues } from "./schemas";

export type ActiveFilter = "active" | "inactive" | "all";

/** ?show= value, or the list's default (drivers show all, vehicles show active). */
export function parseActiveFilter(v: unknown, fallback: ActiveFilter = "active"): ActiveFilter {
  return v === "active" || v === "inactive" || v === "all" ? v : fallback;
}

const activeWhere = (f: ActiveFilter) => (f === "all" ? {} : { active: f === "active" });

export type FleetResult = { ok: true; message: string; id?: string } | { ok: false; message: string; fieldErrors?: Record<string, string> };

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

function contactMethods(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((m): m is string => typeof m === "string") : [];
}

// ───────────────────────── Drivers ─────────────────────────

export async function listDrivers(q: string, f: ActiveFilter) {
  const term = q.trim();
  const rows = await db.driver.findMany({
    where: {
      ...activeWhere(f),
      ...(term
        ? {
            OR: [
              { name: { contains: term } },
              { licenseNumber: { contains: term } },
              ...phoneSearchDigits(term).map((d) => ({ phoneE164: { contains: d } })),
            ],
          }
        : {}),
    },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { allocations: true } } },
  });
  return rows.map((d) => ({
    id: d.id,
    name: d.name,
    phoneE164: d.phoneE164,
    preferredContact: d.preferredContact,
    contactMethods: contactMethods(d.contactMethods),
    licenseNumber: d.licenseNumber,
    active: d.active,
    allocations: d._count.allocations,
  }));
}

export type DriverRow = Awaited<ReturnType<typeof listDrivers>>[number];

export async function saveDriver(id: string | null, raw: DriverFormValues): Promise<FleetResult> {
  const p = driverFormSchema.safeParse(raw);
  if (!p.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrors(p.error.issues) };
  const data = { ...p.data, contactMethods: p.data.contactMethods };
  if (id) {
    const exists = await db.driver.count({ where: { id } });
    if (!exists) return { ok: false, message: "This driver no longer exists." };
    await db.driver.update({ where: { id }, data });
    return { ok: true, message: `${data.name} saved.`, id };
  }
  const created = await db.driver.create({ data, select: { id: true } });
  return { ok: true, message: `${data.name} added.`, id: created.id };
}

export async function setDriverActive(id: string, active: boolean): Promise<FleetResult> {
  const d = await db.driver.findUnique({ where: { id }, select: { name: true } });
  if (!d) return { ok: false, message: "This driver no longer exists." };
  await db.driver.update({ where: { id }, data: { active } });
  return { ok: true, message: `${d.name} ${active ? "reactivated" : "deactivated"}.` };
}

/** Delete only when the driver was never allocated; otherwise deactivate. */
export async function deleteDriver(id: string): Promise<FleetResult> {
  const d = await db.driver.findUnique({ where: { id }, select: { name: true, _count: { select: { allocations: true } } } });
  if (!d) return { ok: false, message: "This driver no longer exists." };
  if (d._count.allocations > 0) return { ok: false, message: `${d.name} has jobs in the history, so deactivate instead of deleting.` };
  await db.driver.delete({ where: { id } });
  return { ok: true, message: `${d.name} deleted.` };
}

// ───────────────────────── Vehicles ─────────────────────────

export async function listVehicles(q: string, f: ActiveFilter) {
  const term = q.trim();
  const rows = await db.vehicle.findMany({
    where: {
      ...activeWhere(f),
      ...(term
        ? {
            OR: [
              { registration: { contains: term } },
              { registration: { contains: term.replace(/\s+/g, "") } },
              { make: { contains: term } },
              { model: { contains: term } },
              { colour: { contains: term } },
              { description: { contains: term } },
            ],
          }
        : {}),
    },
    orderBy: [{ active: "desc" }, { registration: "asc" }],
    include: { _count: { select: { allocations: true } } },
  });
  return rows.map((v) => ({
    id: v.id,
    make: v.make,
    model: v.model,
    colour: v.colour,
    registration: v.registration,
    description: v.description,
    seats: v.seats,
    active: v.active,
    allocations: v._count.allocations,
  }));
}

export type VehicleRow = Awaited<ReturnType<typeof listVehicles>>[number];

export async function saveVehicle(id: string | null, raw: VehicleFormValues): Promise<FleetResult> {
  const p = vehicleFormSchema.safeParse(raw);
  if (!p.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrors(p.error.issues) };
  const data = p.data;
  try {
    if (id) {
      const exists = await db.vehicle.count({ where: { id } });
      if (!exists) return { ok: false, message: "This vehicle no longer exists." };
      await db.vehicle.update({ where: { id }, data });
      return { ok: true, message: `${data.registration} saved.`, id };
    }
    const created = await db.vehicle.create({ data, select: { id: true } });
    return { ok: true, message: `${data.registration} added.`, id: created.id };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const msg = `Another vehicle already has registration ${data.registration}.`;
      return { ok: false, message: msg, fieldErrors: { registration: msg } };
    }
    throw e;
  }
}

export async function setVehicleActive(id: string, active: boolean): Promise<FleetResult> {
  const v = await db.vehicle.findUnique({ where: { id }, select: { registration: true } });
  if (!v) return { ok: false, message: "This vehicle no longer exists." };
  await db.vehicle.update({ where: { id }, data: { active } });
  return { ok: true, message: `${v.registration} ${active ? "reactivated" : "deactivated"}.` };
}

export async function deleteVehicle(id: string): Promise<FleetResult> {
  const v = await db.vehicle.findUnique({ where: { id }, select: { registration: true, _count: { select: { allocations: true } } } });
  if (!v) return { ok: false, message: "This vehicle no longer exists." };
  if (v._count.allocations > 0) return { ok: false, message: `${v.registration} has jobs in the history, so deactivate instead of deleting.` };
  await db.vehicle.delete({ where: { id } });
  return { ok: true, message: `${v.registration} deleted.` };
}

// ───────────────────────── Pickers ─────────────────────────

/** Active drivers and vehicles for the assign pickers, plus each driver's most recent vehicle. */
export async function fleetOptions() {
  const [drivers, vehicles, recent] = await Promise.all([
    db.driver.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.vehicle.findMany({ where: { active: true }, orderBy: { registration: "asc" } }),
    db.allocation.findMany({
      where: { driverId: { not: null }, vehicleId: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { driverId: true, vehicleId: true },
    }),
  ]);
  const lastVehicle = new Map<string, string>();
  for (const a of recent) if (a.driverId && a.vehicleId && !lastVehicle.has(a.driverId)) lastVehicle.set(a.driverId, a.vehicleId);
  return {
    drivers: drivers.map((d) => ({
      id: d.id,
      name: d.name,
      phoneE164: d.phoneE164,
      preferredContact: d.preferredContact as string,
      contactMethods: contactMethods(d.contactMethods),
      licenseNumber: d.licenseNumber,
      lastVehicleId: lastVehicle.get(d.id) ?? null,
    })),
    vehicles: vehicles.map((v) => ({
      id: v.id,
      make: v.make,
      model: v.model,
      colour: v.colour,
      registration: v.registration,
      description: v.description,
      seats: v.seats,
    })),
  };
}

export type FleetOptions = Awaited<ReturnType<typeof fleetOptions>>;
export type DriverOption = FleetOptions["drivers"][number];
export type VehicleOption = FleetOptions["vehicles"][number];
