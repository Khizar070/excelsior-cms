import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";

// Prisma 7 talks to MySQL / MariaDB through the MariaDB driver adapter. One client per process,
// reused across hot reloads in development. Created on first use, so importing this module
// (in tests or at build time) does not need DATABASE_URL.
//
// Connection collation (docs/DEPLOY.md, troubleshooting): every text column is utf8mb4_unicode_ci.
// Left alone, the driver sends `SET NAMES utf8mb4`, and MariaDB 11.5+ maps that to
// utf8mb4_uca1400_ai_ci (character_set_collations). Query parameters and literals then carry
// uca1400 while the columns carry unicode_ci, and `LIKE CONCAT(?, '%')` (Prisma's startsWith /
// contains) fails with error 1267 "Illegal mix of collations". So the connection is pinned to
// utf8mb4_unicode_ci on MySQL 8 and MariaDB alike. JSON columns (utf8mb4_bin) are only read,
// never compared, and are not affected.

export const CONNECTION_COLLATION = "utf8mb4_unicode_ci";
const INIT_SQL = `SET NAMES utf8mb4 COLLATE ${CONNECTION_COLLATION}`;
/** Options this module owns; any value for them in DATABASE_URL is replaced. */
const OWNED = new Set(["charset", "collation", "initSql"]);

/**
 * DATABASE_URL with the connection collation pinned, for the mariadb driver:
 * - `collation=UTF8MB4_UNICODE_CI`: sent in the handshake. `charset` is removed, because the
 *   driver ignores `collation` when both are given.
 * - `initSql=SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci`: runs on every new or reset pooled
 *   connection, after the driver's own charset step, so the server cannot swap in its default.
 * - `prepareCacheLength=0` unless set (the adapter's own default). If the adapter had to add it, it
 *   would re-serialise the query string with URLSearchParams, turning %20 into "+", which the driver
 *   does not decode.
 * The driver decodes each value with decodeURIComponent, so values are encoded the same way here.
 */
export function withConnectionCollation(databaseUrl: string): string {
  const url = new URL(databaseUrl); // throws on a malformed URL, as the driver would
  const hashAt = databaseUrl.indexOf("#");
  const noHash = hashAt === -1 ? databaseUrl : databaseUrl.slice(0, hashAt);
  const queryAt = noHash.indexOf("?");
  const base = queryAt === -1 ? noHash : noHash.slice(0, queryAt);
  const kept = (queryAt === -1 ? "" : noHash.slice(queryAt + 1))
    .split("&")
    .filter((pair) => pair && !OWNED.has(pair.split("=")[0]));
  if (!url.searchParams.has("prepareCacheLength")) kept.push("prepareCacheLength=0");
  kept.push("collation=UTF8MB4_UNICODE_CI", `initSql=${encodeURIComponent(INIT_SQL)}`);
  return `${base}?${kept.join("&")}`;
}

type Adapter = Awaited<ReturnType<PrismaMariaDb["connect"]>>;

/**
 * The adapter, with relation joins reported as unsupported everywhere. The adapter already turns
 * them off on MariaDB, but on MySQL 8.0.13+ it turns them on, and Prisma then loads `include`s with
 * one JSON_OBJECT / JSON_ARRAYAGG query instead of one query per relation. Off on both, local MySQL
 * runs the same SQL as production MariaDB.
 */
export function createAdapter(databaseUrl: string) {
  const inner = new PrismaMariaDb(withConnectionCollation(databaseUrl));
  return {
    provider: inner.provider as "mysql",
    adapterName: inner.adapterName,
    async connect(): Promise<Adapter> {
      const adapter = await inner.connect();
      const info = adapter.getConnectionInfo.bind(adapter);
      adapter.getConnectionInfo = () => ({ ...info(), supportsRelationJoins: false });
      return adapter;
    },
  };
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function getClient(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = new PrismaClient({ adapter: createAdapter(url) });
  globalForPrisma.prisma = client;
  return client;
}

export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
