// Does a fleet vehicle suit a booking? Used to decide whether the assign window may pre-fill a
// driver's last vehicle (docs/08-screens.md section 6). Pure and client-safe.
//
// Fleet vehicles have no type column, so the type is read from their description, make and model,
// and otherwise from the seats. Service level (Standard, Executive) is not compared.

import type { VehicleOption } from "./fleet";

export type VehicleType = "car" | "minibus" | "coach";
type FitVehicle = Pick<VehicleOption, "make" | "model" | "description" | "seats">;

export interface BookedVehicle {
  /** HolidayTaxis vehicle name, e.g. "Private Minibus 1 - 13" */
  vehicleName: string | null;
  unitType: string | null;
  unitCount: number | null;
  pax: number;
}

/** Type named in a text, or null when it names none (e.g. "Private Transfer", "Shared Shuttle"). */
function typeFromText(s: string): VehicleType | null {
  if (/\bmini[ -]?(bus|coach)(es)?\b/i.test(s)) return "minibus";
  if (/\b(coach|bus)(es)?\b/i.test(s)) return "coach";
  if (/\b(cars?|saloon|sedan|estate|hatchback)\b/i.test(s)) return "car";
  return null;
}

/** 5 to 7 seats (MPVs) serve both car and minibus bookings, so only the seat count is checked for them. */
function typeOfVehicle(v: FitVehicle): VehicleType | null {
  const named = typeFromText([v.description, v.make, v.model].filter(Boolean).join(" "));
  if (named || !v.seats) return named;
  if (v.seats <= 4) return "car";
  if (v.seats <= 7) return null;
  return v.seats <= 16 ? "minibus" : "coach";
}

/** Passengers each vehicle must carry: shared over the units of a vehicle booking, rounded up. */
export function paxPerUnit(b: BookedVehicle): number {
  const units = b.unitType === "vehicle" && b.unitCount && b.unitCount > 1 ? b.unitCount : 1;
  return Math.ceil(b.pax / units);
}

/** Why the vehicle does not suit the booking, or null when nothing known speaks against it. */
export function vehicleMisfit(v: FitVehicle, b: BookedVehicle): string | null {
  const need = paxPerUnit(b);
  if (v.seats && v.seats < need) {
    return `it has ${v.seats} seat${v.seats === 1 ? "" : "s"} and this booking needs ${need}${b.unitType === "vehicle" && (b.unitCount ?? 1) > 1 ? " per vehicle" : ""}`;
  }
  const booked = typeFromText(b.vehicleName ?? "");
  const actual = typeOfVehicle(v);
  if (booked && actual && booked !== actual) return `it is a ${actual} and this booking is for a ${booked}`;
  return null;
}
