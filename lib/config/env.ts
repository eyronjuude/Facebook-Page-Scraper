import "@/lib/server-only";
import { z } from "zod";

/**
 * Server-only environment schema. The `@/lib/server-only` import at the top
 * of this file throws at runtime if a client bundle pulls it in. Use
 * `process.env.NEXT_PUBLIC_*` for any browser-exposed values.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_UNPOOLED: z.string().optional(),

  BETTER_AUTH_SECRET: z.string().min(16, "BETTER_AUTH_SECRET must be >= 16 chars"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),

  SEED_USER_EMAIL: z.string().email().optional(),
  SEED_USER_PASSWORD: z.string().min(8).optional(),
  SEED_USER_NAME: z.string().default("Admin"),

  ADSPY_API_BASE_URL: z.string().url().default("https://api.adspy.com"),
  ADSPY_USERNAME: z.string().optional(),
  ADSPY_PASSWORD: z.string().optional(),

  SCRAPECREATORS_API_BASE_URL: z.string().url().default("https://api.scrapecreators.com"),
  SCRAPECREATORS_API_KEY: z.string().optional(),

  CRON_SECRET: z.string().min(16, "CRON_SECRET must be >= 16 chars"),
  // NOTE: There is no env-based AdSpy page cap. The user-supplied
  // `pageCap` field on the search submission is the only mechanism;
  // empty = no cap. See `lib/queue/handlers.ts`.
  QUEUE_PROCESS_MAX_JOBS: z.coerce.number().int().min(1).max(500).default(25),
  /**
   * Wall-clock budget for one `processQueueBounded` invocation. Also used
   * by the handler to decide when to checkpoint a long-running search and
   * defer the remainder to the next cron tick.
   */
  QUEUE_PROCESS_MAX_MS: z.coerce.number().int().min(1000).max(290_000).default(50_000),

  TRELLO_API_KEY: z.string().optional(),
  TRELLO_TOKEN: z.string().optional(),
  TRELLO_BOARD_ID: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Surface clear, actionable error during boot.
   
  console.error("Invalid environment variables:\n", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment. See logs above and update .env.local.");
}

export const env: Env = parsed.data;

export const isProd = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";

/**
 * Live-API credential check used by the queue handler at job start. Returns
 * an array of missing variable names so the failure note can list them
 * explicitly. Never logs or returns the secret values themselves.
 */
export function missingLiveCredentials(): string[] {
  const missing: string[] = [];
  if (!env.ADSPY_USERNAME) missing.push("ADSPY_USERNAME");
  if (!env.ADSPY_PASSWORD) missing.push("ADSPY_PASSWORD");
  if (!env.SCRAPECREATORS_API_KEY) missing.push("SCRAPECREATORS_API_KEY");
  return missing;
}
