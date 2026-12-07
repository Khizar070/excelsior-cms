// Pure helpers shared by the assign window, day sheet and booking detail (client-safe).

/** Vehicles a journey needs: unitcount for vehicle bookings (capped at 10), otherwise one. */
export function requiredVehicles(unitType: string | null, unitCount: number | null): number {
  return unitType === "vehicle" && unitCount && unitCount > 1 ? Math.min(unitCount, 10) : 1;
}

/** True while fewer drivers are assigned than the journey needs vehicles. */
export function needsDriver(unitType: string | null, unitCount: number | null, driversAssigned: number): boolean {
  return driversAssigned < requiredVehicles(unitType, unitCount);
}

export interface SendStateInput {
  /** HolidayTaxis may hold it: 200, 202 or no answer */
  sent: boolean;
  /** 200 and not edited since */
  confirmed: boolean;
  /** Last HTTP status, null when never answered */
  httpStatus: number | null;
}

/** Plain description of where an allocation stands with HolidayTaxis, and whether it should be sent (again). */
export function sendState(a: SendStateInput): { label: string; needsSend: boolean } {
  if (a.confirmed) return { label: "sent to HolidayTaxis", needsSend: false };
  if (a.sent) {
    if (a.httpStatus === 200) return { label: "details edited since sent, send again", needsSend: true };
    if (a.httpStatus === 202) return { label: "sent, HolidayTaxis may not use it (202)", needsSend: true };
    if (a.httpStatus === null) return { label: "no answer from HolidayTaxis, send again", needsSend: true };
    return { label: `last send failed (HTTP ${a.httpStatus}), send again`, needsSend: true };
  }
  if (a.httpStatus) return { label: `send failed (HTTP ${a.httpStatus})`, needsSend: true };
  return { label: "not sent yet", needsSend: true };
}
