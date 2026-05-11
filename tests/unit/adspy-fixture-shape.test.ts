import { describe, expect, it } from "vitest";
import { FIXTURES } from "@/tests/fixtures";
import { AdSpySearchPayload, AdSpySearchResponse, extractAds } from "@/lib/sources/adspy/types";
import { normalizeAdSpyResponse } from "@/lib/sources/adspy/normalize";

/**
 * Static-fixture-based shape tests. The JSON lives in `tests/fixtures/` and
 * mirrors the live AdSpy response — runtime code MUST NOT import from this
 * directory. (Enforced separately by `no-runtime-fixtures.test.ts`.)
 */
describe("AdSpy fixture", () => {
  it("page 1 fixture parses against the AdSpySearchResponse schema", () => {
    const r = AdSpySearchResponse.safeParse(FIXTURES.adspySearchPage1);
    expect(r.success).toBe(true);
  });

  it("page 1 has three ads with actor.userId set", () => {
    const ads = extractAds(FIXTURES.adspySearchPage1);
    expect(ads).toHaveLength(3);
    expect(ads.map((a) => a.actor?.userId)).toEqual([100000000001, 100000000002, 100000000003]);
  });

  it("empty page 2 fixture also parses cleanly", () => {
    const r = AdSpySearchResponse.safeParse(FIXTURES.adspySearchPage2);
    expect(r.success).toBe(true);
    expect(extractAds(FIXTURES.adspySearchPage2)).toHaveLength(0);
  });

  it("normalize extracts 3 candidates from the fixture", () => {
    const norm = normalizeAdSpyResponse(FIXTURES.adspySearchPage1);
    expect(norm.brands).toHaveLength(3);
    expect(norm.brands.map((b) => b.metaPageId)).toEqual([
      "100000000001",
      "100000000002",
      "100000000003",
    ]);
  });

  it("AdSpySearchPayload schema validates the test payload we build", () => {
    const payload = AdSpySearchPayload.parse({
      page: 1,
      siteType: "facebook",
      searches: [{ type: "texts", value: "vitamins", locked: false }],
    });
    expect(payload.page).toBe(1);
  });
});
