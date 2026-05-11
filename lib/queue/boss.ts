import "@/lib/server-only";
import PgBoss from "pg-boss";
import { env } from "@/lib/config/env";
import { logger } from "@/lib/logger";

declare global {
   
  var __PG_BOSS__: PgBoss | undefined;
   
  var __PG_BOSS_STARTED__: Promise<void> | undefined;
}

export const JOB_NAMES = {
  AdspySearch: "adspy.search",
  BrandEnrich: "brand.enrich",
  BrandRefetch: "brand.refetch",
} as const;
export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export interface AdspySearchJobData {
  searchJobId: string;
}
export interface BrandEnrichJobData {
  brandId: string;
}
export interface BrandRefetchJobData {
  brandId: string;
  triggeredByUserId: string;
}

export async function getBoss(): Promise<PgBoss> {
  if (global.__PG_BOSS__ && global.__PG_BOSS_STARTED__) {
    await global.__PG_BOSS_STARTED__;
    return global.__PG_BOSS__;
  }
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL,
    // pg-boss creates a `pgboss` schema for its bookkeeping.
    schema: "pgboss",
    retryLimit: 3,
    retryBackoff: true,
    retryDelay: 30,
    expireInHours: 1,
    archiveCompletedAfterSeconds: 60 * 60 * 24 * 7,
    deleteAfterDays: 30,
  });
  boss.on("error", (err) => logger.error({ err }, "pg-boss error"));
  global.__PG_BOSS__ = boss;
  global.__PG_BOSS_STARTED__ = boss.start().then(async () => {
    // Ensure queues exist (v10 requires explicit createQueue).
    await Promise.all(
      Object.values(JOB_NAMES).map((n) =>
        boss.createQueue(n).catch((err) => {
          // Already exists or race — ignore.
          logger.debug({ err, queue: n }, "createQueue ignored");
        }),
      ),
    );
    logger.info("pg-boss started");
  });
  await global.__PG_BOSS_STARTED__;
  return boss;
}

export async function enqueueAdspySearch(data: AdspySearchJobData) {
  const boss = await getBoss();
  return boss.send(JOB_NAMES.AdspySearch, data, { singletonKey: data.searchJobId });
}

export async function enqueueBrandRefetch(data: BrandRefetchJobData) {
  const boss = await getBoss();
  return boss.send(JOB_NAMES.BrandRefetch, data, { singletonKey: `refetch:${data.brandId}` });
}
