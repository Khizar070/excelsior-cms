import { describe, expect, it, vi } from "vitest";
import { isUnauthorised, UNAUTHORISED } from "./unauthorised";
import { withSession } from "./with-session";

describe("withSession", () => {
  it("returns any other result unchanged and does not leave the page", async () => {
    const leave = vi.fn();
    const action = vi.fn(async (n: number) => ({ ok: false as const, message: `failed ${n}` }));
    await expect(withSession(action, leave)(2)).resolves.toEqual({ ok: false, message: "failed 2" });
    expect(action).toHaveBeenCalledWith(2);
    expect(leave).not.toHaveBeenCalled();
  });

  it("leaves for /login on UNAUTHORISED and never settles, so the caller stops", async () => {
    const leave = vi.fn();
    const settled = vi.fn();
    void withSession(async () => UNAUTHORISED, leave)().then(settled, settled);
    await new Promise((r) => setTimeout(r, 10));
    expect(leave).toHaveBeenCalledTimes(1);
    expect(settled).not.toHaveBeenCalled();
  });

  it("only treats the explicit flag as unauthorised", () => {
    expect(isUnauthorised(UNAUTHORISED)).toBe(true);
    expect(isUnauthorised({ ok: false, message: "Your session has ended. Sign in again." })).toBe(false);
    expect(isUnauthorised(null)).toBe(false);
  });
});
