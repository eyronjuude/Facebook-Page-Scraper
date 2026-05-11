import type { DiscoveredBrand, SearchPageResult } from "../types";
import { facebookPageUrl } from "@/lib/links";
import { extractAds, type AdSpyAd, type AdSpySearchResponse } from "./types";

/**
 * Turn a raw AdSpy /api/ad response into deduplicated candidate page IDs.
 *
 * AdSpy is purely the **discovery source** in our pipeline: it tells us
 * which Meta page IDs to look at. ScrapeCreators is then queried per ID to
 * produce the canonical brand row (name, URL, creation date, active-ad
 * count, canonical Ad Library page id). The `fallback*` fields here are
 * only used to populate a brand row if SC fails — otherwise SC overrides
 * everything.
 *
 * Mirrors `_extract_page_from_ad` in `collectors/adspy.py`.
 */
export function normalizeAdSpyResponse(res: AdSpySearchResponse): SearchPageResult {
  const ads = extractAds(res);
  const byPageId = new Map<string, DiscoveredBrand>();

  for (const ad of ads) {
    const pageId = extractAdSpyPageId(ad);
    if (!pageId) continue;
    if (byPageId.has(pageId)) continue;

    const actor = ad.actor ?? null;
    const fallbackName =
      actor?.name ?? actor?.username ?? ad.page_name ?? ad.advertiser_name ?? null;

    byPageId.set(pageId, {
      metaPageId: pageId,
      source: "adspy",
      fallbackPageName: fallbackName,
      fallbackFacebookPageUrl: facebookPageUrl(pageId),
      raw: ad as Record<string, unknown>,
    });
  }

  return { brands: Array.from(byPageId.values()), rawAdsCount: ads.length };
}

/** Page-id resolution: `actor.userId` > `actor.user_id` > `ad.page_id` > `ad.user_id`. */
export function extractAdSpyPageId(ad: AdSpyAd): string | null {
  const candidates = [ad.actor?.userId, ad.actor?.user_id, ad.page_id, ad.user_id];
  for (const v of candidates) {
    if (v == null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return null;
}

/**
 * AdSpy returns dates like "8-Apr-2018" or sometimes ISO. Coerce to ISO
 * YYYY-MM-DD. Kept here as an exported helper for tests; the brand row's
 * canonical creation date comes from ScrapeCreators, not AdSpy.
 */
export function parseAdSpyCreatedOn(input: unknown): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const trimmed = input.trim();

  // `%d-%b-%Y` with optional leading zero on the day.
  const dmy = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(trimmed);
  if (dmy) {
    const [, d, mon, y] = dmy;
    const monthIdx = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ].indexOf(mon!.toLowerCase());
    if (monthIdx === -1) return null;
    const mm = String(monthIdx + 1).padStart(2, "0");
    const dd = String(Number(d)).padStart(2, "0");
    return `${y}-${mm}-${dd}`;
  }

  const t = Date.parse(trimmed);
  if (!Number.isFinite(t)) return null;
  // Use LOCAL components, not UTC — these are calendar dates, not instants.
  // `toISOString()` shifts dates by one day east of UTC. Same fix as in
  // `scrapecreators/normalize.ts`.
  const dt = new Date(t);
  const y = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}
