import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const signOut = vi.fn();
const findUnique = vi.fn();
const redirect = vi.fn();

vi.mock("@/auth", () => ({ auth: () => auth(), signOut: (o: unknown) => signOut(o) }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: (q: unknown) => findUnique(q) } } }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
// react's cache() memoises per request in React Server Components only; here it must not memoise.
vi.mock("react", () => ({ cache: <T,>(fn: T) => fn }));

const { getActionUser } = await import("./session");

const row = { id: "u1", name: "Admin", email: "a@example.test", role: "admin", active: true, sessionVersion: 3, totpEnabledAt: null };

beforeEach(() => vi.clearAllMocks());

describe("getActionUser", () => {
  it("returns the user and leaves the cookie alone while the session is valid", async () => {
    auth.mockResolvedValue({ user: { id: "u1" }, sessionVersion: 3 });
    findUnique.mockResolvedValue(row);
    await expect(getActionUser()).resolves.toMatchObject({ id: "u1" });
    expect(signOut).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    ["no session", null, row],
    ["revoked session (sessionVersion changed)", { user: { id: "u1" }, sessionVersion: 2 }, row],
    ["disabled account", { user: { id: "u1" }, sessionVersion: 3 }, { ...row, active: false }],
  ])("%s: null, clears the cookie without redirecting", async (_n, session, user) => {
    auth.mockResolvedValue(session);
    findUnique.mockResolvedValue(user);
    await expect(getActionUser()).resolves.toBeNull();
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ redirect: false });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("still returns null when clearing the cookie fails", async () => {
    auth.mockResolvedValue(null);
    signOut.mockRejectedValue(new Error("cookies are read-only"));
    await expect(getActionUser()).resolves.toBeNull();
  });
});
