import { TOTP, Secret } from "otpauth";
import { beforeAll, describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { open, seal } from "./secret-box";
import { clientIp, emailKey, ipKey } from "./throttle";
import { createTotpSecret, generateRecoveryCodes, hashRecoveryCode, matchTotp, normaliseRecoveryCode } from "./two-factor";

beforeAll(() => {
  process.env.AUTH_SECRET ??= "test-auth-secret-that-is-at-least-32-characters-long";
});

describe("password", () => {
  it("hashes with argon2id and verifies", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "correct horse battery")).toBe(true);
    expect(await verifyPassword(hash, "wrong horse battery")).toBe(false);
  });

  it("enforces at least 12 characters", async () => {
    expect(passwordProblem("short-pass1")).toMatch(/at least 12/);
    expect(passwordProblem("twelve-chars")).toBeNull();
    await expect(hashPassword("too-short")).rejects.toThrow();
  });

  it("returns false (after a real hash check) for unknown users", async () => {
    expect(await verifyPassword(null, "whatever-password")).toBe(false);
  });
});

describe("secret box", () => {
  it("round-trips and detects tampering", () => {
    const sealed = seal("JBSWY3DPEHPK3PXP");
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(open(sealed)).toBe("JBSWY3DPEHPK3PXP");
    const parts = sealed.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => open(parts.join("."))).toThrow();
  });
});

describe("TOTP", () => {
  const { secretBase32, uri } = createTotpSecret("admin@example.test");
  const totp = new TOTP({ secret: Secret.fromBase32(secretBase32), digits: 6, period: 30, algorithm: "SHA1" });
  const now = Date.UTC(2026, 11, 6, 12, 0, 10);

  it("creates a standard otpauth URI", () => {
    expect(uri).toMatch(/^otpauth:\/\/totp\/Excelsior%20Cars%20London:admin%40example\.test\?/);
    expect(uri).toContain("issuer=Excelsior%20Cars%20London");
  });

  it("accepts the current code and one step of drift", () => {
    const step = TOTP.counter({ timestamp: now });
    expect(matchTotp(secretBase32, totp.generate({ timestamp: now }), null, now)).toBe(step);
    expect(matchTotp(secretBase32, totp.generate({ timestamp: now - 30_000 }), null, now)).toBe(step - 1);
    expect(matchTotp(secretBase32, totp.generate({ timestamp: now - 120_000 }), null, now)).toBeNull();
  });

  it("rejects a replayed or older step", () => {
    const step = TOTP.counter({ timestamp: now });
    const code = totp.generate({ timestamp: now });
    expect(matchTotp(secretBase32, code, step, now)).toBeNull();
    expect(matchTotp(secretBase32, code, step - 1, now)).toBe(step);
  });

  it("rejects malformed input", () => {
    expect(matchTotp(secretBase32, "12345", null, now)).toBeNull();
    expect(matchTotp(secretBase32, "abcdef", null, now)).toBeNull();
  });
});

describe("recovery codes", () => {
  it("generates 10 distinct readable codes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  });

  it("hashes regardless of case, spaces and dashes, and never stores the code", () => {
    expect(normaliseRecoveryCode(" K7M2-9QPX 4HD8 ")).toBe("k7m29qpx4hd8");
    expect(hashRecoveryCode("k7m2-9qpx-4hd8")).toBe(hashRecoveryCode("K7M2 9QPX 4HD8"));
    expect(hashRecoveryCode("k7m2-9qpx-4hd8")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("throttle keys", () => {
  it("hashes keys so no email or IP is stored", () => {
    expect(emailKey("Admin@Example.test ")).toBe(emailKey("admin@example.test"));
    expect(emailKey("admin@example.test")).toMatch(/^[0-9a-f]{64}$/);
    expect(emailKey("a@b.c")).not.toBe(ipKey("a@b.c"));
  });

  it("reads the client IP from proxy headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBeNull();
  });
});
