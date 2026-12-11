import { beforeEach, describe, expect, it, vi } from "vitest";
import { UNAUTHORISED } from "@/lib/auth/unauthorised";

// Every Server Action checks the session first. When it has ended, the action returns UNAUTHORISED
// (no redirect: Hostinger blocks the loopback fetch Next.js makes for one) and nothing else runs:
// no HolidayTaxis call, no database write.

const user = { id: "u1", name: "Admin", email: "admin@example.test", role: "admin" as const, twoFactorEnabled: false };
const getActionUser = vi.fn();

vi.mock("@/lib/auth/session", () => ({ getActionUser: () => getActionUser() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/auth", () => ({ signOut: vi.fn() }));
vi.mock("qrcode", () => ({ default: { toString: vi.fn(async () => "<svg/>") } }));

const htx = {
  acceptBooking: vi.fn(async () => ({ ok: true, ref: "DEMO-1", message: "Accepted" })),
  reconfirmPickup: vi.fn(async () => ({ ok: true, message: "Reconfirmed" })),
  raiseQuery: vi.fn(async () => ({ ok: true, message: "Query sent" })),
  assignJourney: vi.fn(async () => ({ ok: true, message: "Assigned", outcomes: [] })),
  runSync: vi.fn(async () => ({ status: "success", bookingsChanged: 0, errors: [] })),
};
vi.mock("@/connectors/holidaytaxis/acknowledge", () => ({ acceptBooking: htx.acceptBooking }));
vi.mock("@/connectors/holidaytaxis/booking-ops", () => ({ reconfirmPickup: htx.reconfirmPickup, raiseQuery: htx.raiseQuery }));
vi.mock("@/connectors/holidaytaxis/allocate", () => ({ assignJourney: htx.assignJourney }));
vi.mock("@/connectors/holidaytaxis/sync", () => ({ runSync: htx.runSync }));

const local = {
  addLocalNote: vi.fn(async () => ({ ok: true, message: "Saved" })),
  fleet: vi.fn(async () => ({ ok: true, message: "Saved" })),
  account: vi.fn(async () => ({ ok: true, message: "Done" })),
  beginTwoFactor: vi.fn(() => ({ token: "t", uri: "otpauth://x", secret: "s" })),
  setSetting: vi.fn(),
  sendAlert: vi.fn(async () => true),
};
vi.mock("@/modules/bookings/detail", () => ({ addLocalNote: local.addLocalNote }));
vi.mock("@/modules/dispatch/fleet", () => ({
  saveDriver: local.fleet,
  saveVehicle: local.fleet,
  setDriverActive: local.fleet,
  setVehicleActive: local.fleet,
  deleteDriver: local.fleet,
  deleteVehicle: local.fleet,
}));
vi.mock("@/lib/auth/account", () => ({
  beginTwoFactor: local.beginTwoFactor,
  changePassword: local.account,
  confirmTwoFactor: local.account,
  regenerateRecoveryCodes: local.account,
  signOutEverywhere: local.account,
  turnOffTwoFactor: local.account,
  updateProfile: local.account,
}));
vi.mock("@/lib/mail", () => ({ alertRecipient: vi.fn(async () => "ops@example.test"), isMailConfigured: () => true, sendAlert: local.sendAlert }));
vi.mock("@/lib/settings", () => ({ setSetting: local.setSetting, SettingKey: { alertEmailTo: "alertEmailTo" } }));
vi.mock("@/lib/db", () => ({ db: { setting: { deleteMany: vi.fn() } } }));
vi.mock("@/modules/alerts/alerts", () => ({ checkAlerts: vi.fn() }));

const bookings = await import("./bookings/[ref]/actions");
const pending = await import("./pending/actions");
const settings = await import("./settings/actions");
const dispatch = await import("@/components/dispatch/actions");
const shell = await import("@/components/shell/actions");

const assignInput = { bookingId: "b1", journeyId: "j1", send: true, rows: [{ allocationId: null, driverId: "d1", vehicleId: "v1" }] };
const reconfirmInput = { bookingId: "b1", pickupLocal: "2026-12-12 09:30", accommodation: "Hotel", address1: "1 Road", address2: "", address3: "" };

const ACTIONS: [string, () => Promise<unknown>][] = [
  ["acceptBookingAction", () => pending.acceptBookingAction({ bookingId: "b1", expectedStatus: "PCON" })],
  ["reconfirmAction", () => bookings.reconfirmAction(reconfirmInput)],
  ["raiseQueryAction", () => bookings.raiseQueryAction({ bookingId: "b1", type: "general", note: "Please check" })],
  ["addNoteAction", () => bookings.addNoteAction({ bookingId: "b1", text: "Local note" })],
  ["assignDriverAction", () => dispatch.assignDriverAction(assignInput)],
  ["saveDriverAction", () => dispatch.saveDriverAction({ id: null, values: {} as never })],
  ["saveVehicleAction", () => dispatch.saveVehicleAction({ id: null, values: {} as never })],
  ["setDriverActiveAction", () => dispatch.setDriverActiveAction({ id: "d1", active: false })],
  ["setVehicleActiveAction", () => dispatch.setVehicleActiveAction({ id: "v1", active: false })],
  ["deleteDriverAction", () => dispatch.deleteDriverAction({ id: "d1" })],
  ["deleteVehicleAction", () => dispatch.deleteVehicleAction({ id: "v1" })],
  ["syncNowAction", () => shell.syncNowAction()],
  ["updateProfileAction", () => settings.updateProfileAction({ name: "Admin", email: "admin@example.test" })],
  ["changePasswordAction", () => settings.changePasswordAction({ currentPassword: "x", newPassword: "y", confirmPassword: "y" })],
  ["signOutEverywhereAction", () => settings.signOutEverywhereAction()],
  ["beginTwoFactorAction", () => settings.beginTwoFactorAction()],
  ["confirmTwoFactorAction", () => settings.confirmTwoFactorAction({ token: "t", code: "123456" })],
  ["regenerateRecoveryCodesAction", () => settings.regenerateRecoveryCodesAction({ code: "123456" })],
  ["turnOffTwoFactorAction", () => settings.turnOffTwoFactorAction({ password: "x", code: "123456" })],
  ["saveAlertEmailAction", () => settings.saveAlertEmailAction({ email: "ops@example.test" })],
  ["sendTestAlertAction", () => settings.sendTestAlertAction()],
];

const allSideEffects = () => [...Object.values(htx), ...Object.values(local)];

beforeEach(() => vi.clearAllMocks());

describe("Server Actions when the session has ended", () => {
  it.each(ACTIONS)("%s returns UNAUTHORISED and calls nothing else", async (_name, call) => {
    getActionUser.mockResolvedValue(null);
    await expect(call()).resolves.toEqual(UNAUTHORISED);
    expect(getActionUser).toHaveBeenCalledTimes(1);
    for (const fn of allSideEffects()) expect(fn).not.toHaveBeenCalled();
  });
});

describe("Server Actions with a session: the HolidayTaxis calls are unchanged", () => {
  beforeEach(() => getActionUser.mockResolvedValue(user));

  it("accept checks the session first, then calls acceptBooking once with the user", async () => {
    await expect(pending.acceptBookingAction({ bookingId: "b1", expectedStatus: "PAMM" })).resolves.toMatchObject({ ok: true });
    expect(getActionUser.mock.invocationCallOrder[0]).toBeLessThan(htx.acceptBooking.mock.invocationCallOrder[0]);
    expect(htx.acceptBooking).toHaveBeenCalledExactlyOnceWith({ bookingId: "b1", expectedStatus: "PAMM", userId: "u1" });
  });

  it("reconfirm and query pass the same arguments to the connector", async () => {
    await bookings.reconfirmAction(reconfirmInput);
    const { bookingId, ...input } = reconfirmInput;
    expect(htx.reconfirmPickup).toHaveBeenCalledExactlyOnceWith(bookingId, input, "u1");
    await bookings.raiseQueryAction({ bookingId: "b1", type: "general", note: "Please check" });
    expect(htx.raiseQuery).toHaveBeenCalledExactlyOnceWith("b1", "general", "Please check", "u1");
    expect(getActionUser.mock.invocationCallOrder[0]).toBeLessThan(htx.reconfirmPickup.mock.invocationCallOrder[0]);
  });

  it("assign driver passes the rows and send flag to assignJourney unchanged", async () => {
    await dispatch.assignDriverAction(assignInput);
    expect(htx.assignJourney).toHaveBeenCalledExactlyOnceWith({ ...assignInput, userId: "u1" });
    expect(getActionUser.mock.invocationCallOrder[0]).toBeLessThan(htx.assignJourney.mock.invocationCallOrder[0]);
  });
});
