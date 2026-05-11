import "@/lib/server-only";
import type { EnrichmentSource, BrandEnrichment } from "../types";
import { createScrapeCreatorsClient, type ScrapeCreatorsClient } from "./client";
import { normalizeProfile } from "./normalize";

/**
 * Two-phase ScrapeCreators enrichment, matching the verified Python pattern:
 *
 * 1. Profile call returns `creationDate` AND the canonical Meta Ad Library
 *    page id under `adLibrary.pageId`.
 * 2. Only if Phase 1 yielded a canonical id do we call `/adLibrary/company/ads`
 *    for `searchResultsCount` (active-ad count). No canonical id means the
 *    page has never advertised — write `activeAdsCount = 0` directly.
 *
 * Tests inject a stub `ScrapeCreatorsClient` via
 * `createScrapeCreatorsEnricher({ client })` — there is no runtime
 * mock-mode flag.
 */
export interface CreateEnricherOpts {
  client?: ScrapeCreatorsClient;
}

export function createScrapeCreatorsEnricher(opts: CreateEnricherOpts = {}): EnrichmentSource {
  const client = opts.client ?? createScrapeCreatorsClient();
  return {
    name: "scrapecreators",
    async enrichByPageId(adspyPageId: string): Promise<BrandEnrichment> {
      const profile = await client.getFacebookProfile({ pageId: adspyPageId });
      const base = normalizeProfile(adspyPageId, profile);

      if (!base.metaAdLibraryPageId) {
        return { ...base, activeAdsCount: 0 };
      }

      try {
        const activeAdsCount = await client.getActiveAdCount(base.metaAdLibraryPageId);
        return { ...base, activeAdsCount };
      } catch {
        // Phase 2 is best-effort: profile data still lands, count stays null.
        return base;
      }
    },
  };
}
