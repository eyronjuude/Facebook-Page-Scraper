import "@/lib/server-only";
import { env } from "@/lib/config/env";
import { ExternalAuthError } from "@/lib/errors";
import { childLogger } from "@/lib/logger";
import { fetchWithRetry } from "@/lib/sources/http";
import { facebookPageUrl } from "@/lib/links";
import { ScrapeCreatorsProfile, ScrapeCreatorsActiveAdsResponse } from "./types";

const log = childLogger({ adapter: "scrapecreators" });

const BASE_VERSION_SUFFIX = "/v1";

export interface ScrapeCreatorsClient {
  /**
   * Phase-1 enrichment. Pass the AdSpy page ID (user-style); we build the
   * URL and let ScrapeCreators resolve it. The response surfaces the
   * canonical Meta Ad Library page id under `adLibrary.pageId`.
   */
  getFacebookProfile(args: { pageId?: string; url?: string }): Promise<ScrapeCreatorsProfile>;
  /**
   * Phase-2 enrichment. MUST receive the canonical Meta Ad Library page id
   * (from `profile.adLibrary.pageId`). AdSpy's page id returns 0.
   */
  getActiveAdCount(metaAdLibraryPageId: string): Promise<number>;
}

/**
 * Live ScrapeCreators client. No mock-mode fallback — missing API key
 * throws `ExternalAuthError`, which the queue handler surfaces as an
 * `external.auth` job failure. Tests inject a stub via
 * `createScrapeCreatorsEnricher({ client: stub })`.
 */
export function createScrapeCreatorsClient(): ScrapeCreatorsClient {
  return {
    async getFacebookProfile({ pageId, url }) {
      if (!pageId && !url) throw new Error("pageId or url is required");

      const key = env.SCRAPECREATORS_API_KEY;
      if (!key)
        throw new ExternalAuthError(
          "ScrapeCreators API key is not configured. Set SCRAPECREATORS_API_KEY in the server environment.",
        );

      // The verified pattern: pass `url=https://www.facebook.com/<pageId>`.
      // The profile endpoint resolves either URL or username.
      const resolvedUrl = url ?? facebookPageUrl(pageId!);
      const qs = new URLSearchParams({ url: resolvedUrl });

      const res = await fetchWithRetry(
        `${env.SCRAPECREATORS_API_BASE_URL}${BASE_VERSION_SUFFIX}/facebook/profile?${qs.toString()}`,
        {
          headers: { "x-api-key": key, accept: "application/json" },
          label: "scrapecreators.profile",
          retries: 2,
        },
      );
      log.debug({ pageId, url }, "scrapecreators profile fetched");
      return ScrapeCreatorsProfile.parse(await res.json());
    },

    async getActiveAdCount(metaAdLibraryPageId: string) {
      if (!metaAdLibraryPageId)
        throw new Error("metaAdLibraryPageId is required (use profile.adLibrary.pageId)");

      const key = env.SCRAPECREATORS_API_KEY;
      if (!key)
        throw new ExternalAuthError(
          "ScrapeCreators API key is not configured. Set SCRAPECREATORS_API_KEY in the server environment.",
        );

      const qs = new URLSearchParams({ pageId: metaAdLibraryPageId, status: "ACTIVE" });
      const res = await fetchWithRetry(
        `${env.SCRAPECREATORS_API_BASE_URL}${BASE_VERSION_SUFFIX}/facebook/adLibrary/company/ads?${qs.toString()}`,
        {
          headers: { "x-api-key": key, accept: "application/json" },
          label: "scrapecreators.active-ads",
          retries: 2,
        },
      );
      const json = ScrapeCreatorsActiveAdsResponse.parse(await res.json());
      return Number(json.searchResultsCount ?? 0);
    },
  };
}
