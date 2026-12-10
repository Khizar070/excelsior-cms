import { describe, expect, it } from "vitest";
import { demoSeedProblem, isDeleteConfirmed, isDemoRef, looksLikeRealApiKey } from "./guard";

describe("looksLikeRealApiKey", () => {
  it("treats empty, missing and pending as not real", () => {
    for (const k of [undefined, "", "   ", "pending", "PENDING", " Pending "]) expect(looksLikeRealApiKey(k)).toBe(false);
  });
  it("treats anything else as real", () => {
    for (const k of ["abc123", "mock-key", "pending-1", "x"]) expect(looksLikeRealApiKey(k)).toBe(true);
  });
});

describe("demoSeedProblem", () => {
  it("allows development without a flag", () => {
    expect(demoSeedProblem({ nodeEnv: "development", apiKey: "" }, [])).toBeNull();
  });
  it("needs --confirm-demo in production", () => {
    expect(demoSeedProblem({ nodeEnv: "production", apiKey: "pending" }, [])).toMatch(/--confirm-demo/);
    expect(demoSeedProblem({ nodeEnv: "production", apiKey: "pending" }, ["--confirm-demo"])).toBeNull();
    expect(demoSeedProblem({ nodeEnv: "production" }, ["node", "x", "--confirm-demo"])).toBeNull();
  });
  it("refuses a real-looking key, flag or not, in any environment", () => {
    expect(demoSeedProblem({ nodeEnv: "production", apiKey: "live-key" }, ["--confirm-demo"])).toMatch(/HTX_API_KEY/);
    expect(demoSeedProblem({ nodeEnv: "development", apiKey: "live-key" }, [])).toMatch(/HTX_API_KEY/);
  });
});

describe("isDeleteConfirmed", () => {
  it("accepts only DELETE", () => {
    expect(isDeleteConfirmed("DELETE")).toBe(true);
    expect(isDeleteConfirmed(" DELETE\n")).toBe(true);
    for (const a of ["delete", "yes", "", null, undefined, "DELETE ALL"]) expect(isDeleteConfirmed(a)).toBe(false);
  });
});

describe("isDemoRef", () => {
  it("matches the DEMO- prefix only", () => {
    expect(isDemoRef("DEMO-100001")).toBe(true);
    for (const r of ["HTX-100001", "demo-100001", "XDEMO-1", "", null]) expect(isDemoRef(r)).toBe(false);
  });
});
