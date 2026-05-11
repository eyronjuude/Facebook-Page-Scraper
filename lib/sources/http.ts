import "@/lib/server-only";
import {
  ExternalAuthError,
  ExternalRateLimitError,
  ExternalServiceError,
  ExternalValidationError,
} from "@/lib/errors";
import { sleep } from "@/lib/utils";
import { logger } from "@/lib/logger";

export interface FetchOptions extends RequestInit {
  /** Number of retries on transient errors (default 2). */
  retries?: number;
  /** Identifier used in logs and error messages. */
  label?: string;
  /** Timeout per attempt (ms). */
  timeoutMs?: number;
}

const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * Thin fetch wrapper that maps HTTP errors to AppError subclasses, retries
 * transient failures with exponential backoff + jitter, and applies a hard
 * per-attempt timeout. All external clients must funnel through here.
 */
export async function fetchWithRetry(url: string, opts: FetchOptions = {}): Promise<Response> {
  const { retries = 2, label = "external", timeoutMs = 20_000, ...init } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) return res;

      const status = res.status;
      const body = await safeReadText(res);
      const meta = { label, status, url, body: truncate(body, 500) };

      if (status === 401 || status === 403)
        throw new ExternalAuthError(`${label} auth failed`, meta);
      if (status === 400 || status === 422)
        throw new ExternalValidationError(`${label} validation error`, meta);
      if (status === 429) {
        const retryAfter = Number(res.headers.get("retry-after"));
        if (attempt < retries) {
          const wait = Number.isFinite(retryAfter) ? retryAfter * 1000 : backoff(attempt);
          logger.warn({ ...meta, wait }, "rate-limit, backing off");
          await sleep(wait);
          continue;
        }
        throw new ExternalRateLimitError(`${label} rate limit`, {
          retryAfterMs: Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined,
          meta,
        });
      }

      if (TRANSIENT_STATUS.has(status) && attempt < retries) {
        await sleep(backoff(attempt));
        continue;
      }
      throw new ExternalServiceError(`${label} HTTP ${status}`, { status, meta });
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (err instanceof DOMException && err.name === "AbortError" && attempt < retries) {
        await sleep(backoff(attempt));
        continue;
      }
      if (
        err instanceof ExternalAuthError ||
        err instanceof ExternalValidationError ||
        err instanceof ExternalRateLimitError
      ) {
        throw err;
      }
      if (attempt < retries) {
        await sleep(backoff(attempt));
        continue;
      }
      if (err instanceof ExternalServiceError) throw err;
      throw new ExternalServiceError(`${label} network error`, { cause: err });
    }
  }
  throw lastErr instanceof Error ? lastErr : new ExternalServiceError(`${label} failed`);
}

function backoff(attempt: number): number {
  const base = 300 * Math.pow(2, attempt);
  return base + Math.floor(Math.random() * 200);
}

async function safeReadText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
