import "@/lib/server-only";
import { env } from "@/lib/config/env";
import { ExternalAuthError, ExternalValidationError } from "@/lib/errors";
import { childLogger } from "@/lib/logger";
import { fetchWithRetry } from "@/lib/sources/http";
import {
  AdSpySearchPayload,
  AdSpySearchResponse,
  AdSpyTokenResponse,
  type AdSpySearchPayloadInput,
} from "./types";

const log = childLogger({ adapter: "adspy" });

/** Live AdSpy tokens default to `expires_in = 86400` (24h). Refresh 300s before. */
const DEFAULT_TOKEN_TTL_SEC = 86_400;
const TOKEN_REFRESH_SKEW_MS = 300_000;

interface TokenCacheEntry {
  token: string;
  expiresAt: number;
}
let tokenCache: TokenCacheEntry | null = null;
let tokenInflight: Promise<string> | null = null;

async function getToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 5_000) return tokenCache.token;
  if (tokenInflight) return tokenInflight;

  const { ADSPY_USERNAME: u, ADSPY_PASSWORD: p, ADSPY_API_BASE_URL } = env;
  if (!u || !p) {
    // Surfaced to the queue handler as an `external.auth` job failure with a
    // safe, non-secret message. No fallback path — searches require live creds.
    throw new ExternalAuthError(
      "AdSpy credentials are not configured. Set ADSPY_USERNAME and ADSPY_PASSWORD in the server environment.",
    );
  }

  tokenInflight = (async () => {
    const body = new URLSearchParams({ username: u, password: p, grant_type: "password" });
    const res = await fetchWithRetry(`${ADSPY_API_BASE_URL}/api/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      label: "adspy.token",
      retries: 1,
    });
    const json = AdSpyTokenResponse.parse(await res.json());
    const ttlSec = json.expires_in ?? DEFAULT_TOKEN_TTL_SEC;
    tokenCache = {
      token: json.access_token,
      expiresAt: Date.now() + ttlSec * 1000 - TOKEN_REFRESH_SKEW_MS,
    };
    log.debug({ ttlSec }, "adspy token acquired");
    return json.access_token;
  })().finally(() => {
    tokenInflight = null;
  });
  return tokenInflight;
}

export interface AdSpyClient {
  search(input: AdSpySearchPayloadInput): Promise<AdSpySearchResponse>;
}

/**
 * Live AdSpy client. There is no mock-mode fallback — if credentials are
 * missing, `search()` throws `ExternalAuthError` and the queue handler
 * marks the job failed with a clear note. Tests inject a stub `AdSpyClient`
 * implementation via `createAdSpySource({ client: stub })` instead of
 * configuring a runtime toggle.
 */
export function createAdSpyClient(): AdSpyClient {
  return {
    async search(input) {
      const parsed = AdSpySearchPayload.safeParse(input);
      if (!parsed.success) {
        throw new ExternalValidationError("Invalid AdSpy payload", {
          issues: parsed.error.flatten(),
        });
      }
      const token = await getToken();
      const res = await fetchWithRetry(`${env.ADSPY_API_BASE_URL}/api/ad`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsed.data),
        label: "adspy.search",
        retries: 2,
      });
      const json = await res.json();
      return AdSpySearchResponse.parse(json);
    },
  };
}

/** Reset cached token (used by tests). */
export function _resetAdSpyTokenCache() {
  tokenCache = null;
  tokenInflight = null;
}
