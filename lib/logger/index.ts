import "@/lib/server-only";
import pino, { type Logger } from "pino";
import { env, isProd } from "@/lib/config/env";

export const logger: Logger = pino({
  level: env.LOG_LEVEL,
  base: { service: "brand-discovery-console" },
  redact: {
    paths: [
      "password",
      "*.password",
      "authorization",
      "headers.authorization",
      "*.apiKey",
      "ADSPY_PASSWORD",
      "SCRAPECREATORS_API_KEY",
      "BETTER_AUTH_SECRET",
      "CRON_SECRET",
    ],
    censor: "[REDACTED]",
  },
  transport: isProd
    ? undefined
    : {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "SYS:HH:MM:ss.l" },
      },
});

export function childLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}
