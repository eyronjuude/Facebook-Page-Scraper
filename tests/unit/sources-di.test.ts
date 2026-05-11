import { describe, expect, it, vi } from "vitest";
import { FIXTURES } from "@/tests/fixtures";
import { createAdSpySource } from "@/lib/sources/adspy/source";
import { createScrapeCreatorsEnricher } from "@/lib/sources/scrapecreators/source";
import type { AdSpyClient } from "@/lib/sources/adspy/client";
import type { ScrapeCreatorsClient } from "@/lib/sources/scrapecreators/client";

/**
 * Verifies the DI seam: source factories accept a stub client and use it
 * instead of constructing the live one. This is the substitute for the
 * old runtime mock-mode flag — fixtures + injection only, no env toggle.
 */
describe("createAdSpySource(client)", () => {
  it("calls the injected AdSpy client with the built payload", async () => {
    const search = vi.fn().mockResolvedValue(FIXTURES.adspySearchPage1);
    const stub: AdSpyClient = { search };
    const source = createAdSpySource({ client: stub });

    const result = await source.search({ keyword: "vitamins", language: "eng" }, 1);

    expect(search).toHaveBeenCalledOnce();
    const arg = search.mock.calls[0]![0];
    expect(arg.page).toBe(1);
    expect(arg.languages).toEqual(["eng"]);
    expect(arg.searches?.[0]).toMatchObject({ value: "vitamins", type: "texts" });
    // Broad search → AdSpy receives no narrowing filters beyond what we set.
    expect(arg.seenBetween).toBeUndefined();
    expect(arg.createdBetween).toBeUndefined();
    expect(arg.countries).toBeUndefined();
    expect(result.brands).toHaveLength(3);
  });

  it("page 2 returns no candidates so the handler will stop paginating", async () => {
    const search = vi.fn().mockResolvedValue(FIXTURES.adspySearchPage2);
    const source = createAdSpySource({ client: { search } });
    const result = await source.search({ keyword: "vitamins" }, 2);
    expect(result.brands).toHaveLength(0);
    expect(result.rawAdsCount).toBe(0);
  });
});

describe("createScrapeCreatorsEnricher(client)", () => {
  it("calls profile() with the AdSpy page id and then getActiveAdCount with the canonical id", async () => {
    const getFacebookProfile = vi.fn().mockResolvedValue(FIXTURES.scrapecreatorsProfile);
    const getActiveAdCount = vi
      .fn()
      .mockResolvedValue(FIXTURES.scrapecreatorsActiveAds.searchResultsCount ?? 0);
    const stub: ScrapeCreatorsClient = { getFacebookProfile, getActiveAdCount };

    const enricher = createScrapeCreatorsEnricher({ client: stub });
    const out = await enricher.enrichByPageId("100000000001");

    expect(getFacebookProfile).toHaveBeenCalledWith({ pageId: "100000000001" });
    expect(getActiveAdCount).toHaveBeenCalledWith("987654321");
    expect(out.metaPageId).toBe("100000000001");
    expect(out.metaAdLibraryPageId).toBe("987654321");
    expect(out.activeAdsCount).toBe(42);
    expect(out.pageCreationDate).toBe("2022-11-25");
  });

  it("skips phase-2 when the profile has no adLibrary block — returns activeAdsCount: 0", async () => {
    const getFacebookProfile = vi.fn().mockResolvedValue(FIXTURES.scrapecreatorsProfileNoAdLibrary);
    const getActiveAdCount = vi.fn();
    const enricher = createScrapeCreatorsEnricher({
      client: { getFacebookProfile, getActiveAdCount },
    });

    const out = await enricher.enrichByPageId("100000000001");

    expect(getActiveAdCount).not.toHaveBeenCalled();
    expect(out.metaAdLibraryPageId).toBeNull();
    expect(out.activeAdsCount).toBe(0);
  });

  it("falls back to profile-only data when phase-2 throws", async () => {
    const getFacebookProfile = vi.fn().mockResolvedValue(FIXTURES.scrapecreatorsProfile);
    const getActiveAdCount = vi.fn().mockRejectedValue(new Error("upstream 500"));
    const enricher = createScrapeCreatorsEnricher({
      client: { getFacebookProfile, getActiveAdCount },
    });

    const out = await enricher.enrichByPageId("100000000001");
    expect(out.metaAdLibraryPageId).toBe("987654321");
    expect(out.activeAdsCount).toBeNull();
  });
});
