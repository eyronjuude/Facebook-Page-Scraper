/**
 * Test-only fixtures. **Never import from runtime code** — this directory
 * lives under `tests/` precisely so the runtime bundle graph cannot reach
 * it. Tests load the static JSON below and feed it to the real parsers /
 * normalizers, OR pass these via dependency injection to stubbed clients.
 *
 * Adding new fixtures: prefer a static JSON file (mirroring the actual API
 * shape) plus a typed loader here. Avoid parameterized fixture builders —
 * they encourage hidden coupling between tests.
 */
import adspyResponse from "./adspy-response.json";
import adspyEmptyResponse from "./adspy-empty-response.json";
import scrapecreatorsProfile from "./scrapecreators-profile-response.json";
import scrapecreatorsProfileNoAdLibrary from "./scrapecreators-profile-no-adlibrary.json";
import scrapecreatorsActiveAds from "./scrapecreators-active-ads-response.json";

import type { AdSpySearchResponse } from "@/lib/sources/adspy/types";
import type {
  ScrapeCreatorsProfile,
  ScrapeCreatorsActiveAdsResponse,
} from "@/lib/sources/scrapecreators/types";

export const FIXTURES = {
  /** Three deterministic ads — actor.userId 100000000001..003. */
  adspySearchPage1: adspyResponse as AdSpySearchResponse,
  /** Page 2 returns no ads so the loop terminates. */
  adspySearchPage2: adspyEmptyResponse as AdSpySearchResponse,
  /** SC profile with an `adLibrary.pageId` — canonical Meta id present. */
  scrapecreatorsProfile: scrapecreatorsProfile as ScrapeCreatorsProfile,
  /** SC profile WITHOUT adLibrary block — page has never advertised. */
  scrapecreatorsProfileNoAdLibrary: scrapecreatorsProfileNoAdLibrary as ScrapeCreatorsProfile,
  /** Phase-2 active-ad-count payload. */
  scrapecreatorsActiveAds: scrapecreatorsActiveAds as ScrapeCreatorsActiveAdsResponse,
} as const;
