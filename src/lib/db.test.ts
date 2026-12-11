import { describe, expect, it, vi } from "vitest";

// Stand-in for the adapter: records the URL it was given and reports relation joins as supported,
// as the real one does on MySQL 8.0.13+.
const given: string[] = [];
vi.mock("@prisma/adapter-mariadb", () => ({
  PrismaMariaDb: class {
    provider = "mysql";
    adapterName = "@prisma/adapter-mariadb";
    constructor(url: string) {
      given.push(url);
    }
    async connect() {
      return { getConnectionInfo: () => ({ schemaName: "app", supportsRelationJoins: true }) };
    }
  },
}));
vi.mock("@/generated/prisma/client", () => ({ PrismaClient: class {} }));

const { createAdapter, withConnectionCollation } = await import("./db");

/** The mariadb driver's URL option parsing: split on "&", decode each value with decodeURIComponent. */
function driverOptions(url: string): Record<string, string> {
  const query = url.split("?")[1] ?? "";
  return Object.fromEntries(
    query.split("&").filter(Boolean).map((kv) => {
      const i = kv.indexOf("=");
      return [kv.slice(0, i), decodeURIComponent(kv.slice(i + 1))];
    }),
  );
}

/** What @prisma/adapter-mariadb does to a URL string before handing it to the driver. */
function adapterNormalise(url: string): string {
  const u = new URL(url);
  if (!u.searchParams.has("prepareCacheLength")) u.searchParams.set("prepareCacheLength", "0");
  if (u.protocol === "mysql:") u.protocol = "mariadb:";
  return u.toString();
}

const SET_NAMES = "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci";

describe("withConnectionCollation", () => {
  it("pins the collation and the init query, and keeps everything else as written", () => {
    const out = withConnectionCollation("mysql://app:p%40ss%2Bw0rd@db.example.test:3306/excelsior?connectionLimit=5&sslaccept=strict");
    expect(out.startsWith("mysql://app:p%40ss%2Bw0rd@db.example.test:3306/excelsior?")).toBe(true);
    expect(driverOptions(out)).toEqual({
      connectionLimit: "5",
      sslaccept: "strict",
      prepareCacheLength: "0",
      collation: "UTF8MB4_UNICODE_CI",
      initSql: SET_NAMES,
    });
  });

  it("replaces charset, collation and initSql from DATABASE_URL (the driver ignores collation next to charset)", () => {
    const out = withConnectionCollation("mariadb://u:p@h/d?charset=utf8mb4&collation=UTF8MB4_UCA1400_AI_CI&initSql=SELECT%201");
    const opts = driverOptions(out);
    expect(opts).not.toHaveProperty("charset");
    expect(opts.collation).toBe("UTF8MB4_UNICODE_CI");
    expect(opts.initSql).toBe(SET_NAMES);
  });

  it("keeps a prepareCacheLength that is already set", () => {
    expect(driverOptions(withConnectionCollation("mysql://u:p@h/d?prepareCacheLength=256")).prepareCacheLength).toBe("256");
  });

  it("survives the adapter's own rewrite: the init query still has spaces, not '+'", () => {
    for (const url of ["mysql://u:p@h/d", "mysql://u:p@h/d?prepareCacheLength=0", "mysql://u:p@h/d?a=1#frag"]) {
      const sent = adapterNormalise(withConnectionCollation(url));
      expect(sent.startsWith("mariadb://")).toBe(true);
      expect(driverOptions(sent).initSql).toBe(SET_NAMES);
      expect(driverOptions(sent).collation).toBe("UTF8MB4_UNICODE_CI");
    }
  });

  it("rejects a malformed URL", () => {
    expect(() => withConnectionCollation("not a url")).toThrow();
  });
});

describe("createAdapter", () => {
  it("passes the pinned URL to the adapter and turns relation joins off, as on MariaDB", async () => {
    given.length = 0;
    const factory = createAdapter("mysql://u:p@h/d");
    expect(factory.provider).toBe("mysql");
    expect(driverOptions(given[0]).initSql).toBe(SET_NAMES);
    const adapter = await factory.connect();
    expect(adapter.getConnectionInfo()).toEqual({ schemaName: "app", supportsRelationJoins: false });
  });
});
