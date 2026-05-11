import "@/lib/server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/config/env";
import * as schema from "@/db/schema";

declare global {
  // Reuse the pool across HMR reloads in dev to avoid leaking sockets.
   
  var __PG_POOL__: Pool | undefined;
}

function buildPool(): Pool {
  // SSL config comes entirely from the connection string (`sslmode=verify-full`
  // for Neon and other publicly-trusted CAs). If your provider uses a private
  // CA, set ssl: { ca: fs.readFileSync(...) } here instead of disabling
  // verification.
  return new Pool({
    connectionString: env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30_000,
  });
}

export const pgPool: Pool = global.__PG_POOL__ ?? buildPool();
if (env.NODE_ENV !== "production") global.__PG_POOL__ = pgPool;

export const db = drizzle(pgPool, { schema });
export type Db = typeof db;
export { schema };
