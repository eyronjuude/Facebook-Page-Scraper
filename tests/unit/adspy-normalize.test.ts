import { describe, expect, it } from "vitest";
import {
  normalizeAdSpyResponse,
  extractAdSpyPageId,
  parseAdSpyCreatedOn,
} from "@/lib/sources/adspy/normalize";

/**
 * AdSpy normalize emits LEAN DiscoveredBrand candidates: page ID +
 * fallback name/URL. Brand details (creation date, active ads, canonical
 * Meta Ad Library id) come from ScrapeCreators downstream — those fields
 * are NOT on DiscoveredBrand. See `lib/sources/types.ts`.
 */
describe("normalizeAdSpyResponse", () => {
  it("extracts page id from actor.userId (verified-working path)", () => {
    const res = normalizeAdSpyResponse({
      ads: [
        {
          id: "ad1",
          actor: { userId: 12345, name: "Brand A", username: "brand_a" },
          createdOn: "2021-01-10T00:00:00",
        },
      ],
    });
    expect(res.brands).toHaveLength(1);
    expect(res.brands[0]!.metaPageId).toBe("12345");
    expect(res.brands[0]!.fallbackPageName).toBe("Brand A");
    expect(res.brands[0]!.fallbackFacebookPageUrl).toBe("https://www.facebook.com/12345");
  });

  it("falls back to actor.username when actor.name is missing", () => {
    const res = normalizeAdSpyResponse({
      ads: [{ id: "ad1", actor: { userId: 12345, username: "brand_a" } }],
    });
    expect(res.brands[0]!.fallbackPageName).toBe("brand_a");
  });

  it("dedupes ads sharing a page id and keeps the first occurrence", () => {
    const res = normalizeAdSpyResponse({
      ads: [
        { id: "a1", actor: { userId: 999, name: "Brand A" } },
        { id: "a2", actor: { userId: 999, name: "Brand A (later)" } },
        { id: "a3", actor: { userId: 1000, name: "Brand B" } },
      ],
    });
    expect(res.brands).toHaveLength(2);
    expect(res.brands[0]!.fallbackPageName).toBe("Brand A");
    expect(res.brands[1]!.metaPageId).toBe("1000");
    expect(res.rawAdsCount).toBe(3);
  });

  it("accepts the bare-array response form", () => {
    const res = normalizeAdSpyResponse([{ id: "a", actor: { userId: 1, name: "X" } }]);
    expect(res.brands).toHaveLength(1);
  });

  it("falls back to ad.page_id / ad.user_id when actor is missing", () => {
    expect(extractAdSpyPageId({ id: "x", page_id: 42 })).toBe("42");
    expect(extractAdSpyPageId({ id: "x", user_id: 7 })).toBe("7");
    expect(extractAdSpyPageId({ id: "x" })).toBeNull();
  });

  it("does NOT populate brand-detail fields — those are SC's job", () => {
    const res = normalizeAdSpyResponse({
      ads: [{ id: "a", actor: { userId: 7, name: "X" }, createdOn: "8-Apr-2018" }],
    });
    const b = res.brands[0]!;
    // These fields aren't on DiscoveredBrand at all now. Asserting via `in`.
    expect("pageCreationDate" in b).toBe(false);
    expect("activeAdsCount" in b).toBe(false);
    expect("adLibraryUrl" in b).toBe(false);
    expect("metaAdLibraryPageId" in b).toBe(false);
  });
});

/** parseAdSpyCreatedOn is still exported for tests of the date parser itself. */
describe("parseAdSpyCreatedOn", () => {
  it("parses AdSpy `8-Apr-2018` to ISO yyyy-MM-dd", () => {
    expect(parseAdSpyCreatedOn("8-Apr-2018")).toBe("2018-04-08");
  });

  it("parses ISO timestamps", () => {
    expect(parseAdSpyCreatedOn("2021-01-10T00:00:00")).toBe("2021-01-10");
  });

  it("returns null for blank/garbage", () => {
    expect(parseAdSpyCreatedOn(null)).toBeNull();
    expect(parseAdSpyCreatedOn("")).toBeNull();
    expect(parseAdSpyCreatedOn("not a date")).toBeNull();
  });
});
