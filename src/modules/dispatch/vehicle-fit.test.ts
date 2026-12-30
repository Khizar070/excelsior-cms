import { describe, expect, it } from "vitest";
import { paxPerUnit, vehicleMisfit } from "./vehicle-fit";

const booking = (vehicleName: string | null, pax: number, unitCount = 1, unitType = "vehicle") => ({ vehicleName, pax, unitCount, unitType });
const car = { make: "Toyota", model: "Prius", description: "Standard car", seats: 4 };
const mpv = { make: "Mercedes-Benz", model: "V-Class", description: "Executive MPV", seats: 7 };
const minibus = { make: "Ford", model: "Transit", description: "Minibus", seats: 16 };

describe("vehicle fit", () => {
  it("shares passengers over the units of a vehicle booking, rounded up", () => {
    expect(paxPerUnit(booking(null, 40, 13))).toBe(4);
    expect(paxPerUnit(booking(null, 13, 13))).toBe(1);
    expect(paxPerUnit(booking(null, 5, 5, "passenger"))).toBe(5);
  });

  it("refuses too few seats", () => {
    expect(vehicleMisfit(mpv, booking("Private Transfer", 8))).toMatch(/has 7 seats and this booking needs 8$/);
    expect(vehicleMisfit(mpv, booking("Private Transfer", 16, 2))).toMatch(/needs 8 per vehicle/);
    expect(vehicleMisfit(mpv, booking("Private Transfer", 14, 2))).toBeNull();
  });

  it("refuses another type even when the seats are enough", () => {
    expect(vehicleMisfit(car, booking("Private Minibus 1 - 13", 13, 13))).toBe("it is a car and this booking is for a minibus");
    expect(vehicleMisfit(minibus, booking("Private Standard Car 1 - 3", 2))).toBe("it is a minibus and this booking is for a car");
  });

  it("reads the type from the seats when the details name none", () => {
    const plain = { make: "Mercedes-Benz", model: "E-Class", description: null };
    expect(vehicleMisfit({ ...plain, seats: 3 }, booking("Private Minibus 1 - 8", 2))).toMatch(/is a car/);
    expect(vehicleMisfit({ ...plain, seats: 8 }, booking("Private Minibus 1 - 8", 8))).toBeNull();
  });

  it("accepts a vehicle when nothing known speaks against it", () => {
    expect(vehicleMisfit(car, booking("Private Executive Car 1 - 3", 3))).toBeNull();
    expect(vehicleMisfit(mpv, booking("Private Minibus 1 - 8", 7))).toBeNull();
    expect(vehicleMisfit({ make: null, model: null, description: null, seats: null }, booking("Private Minibus 1 - 8", 8))).toBeNull();
    expect(vehicleMisfit(car, booking(null, 3))).toBeNull();
  });
});
