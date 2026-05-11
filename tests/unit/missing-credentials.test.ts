import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { createAdSpyClient, _resetAdSpyTokenCache } from "@/lib/sources/adspy/client";
import { createScrapeCreatorsClient } from "@/lib/sources/scrapecreators/client";
import { ExternalAuthError } from "@/lib/errors";

/**
 * Live-API clients must throw `ExternalAuthError` — and never fall back
 * to mock data — when credentials are missing. The queue handler relies
 * on this to surface a clean `external.auth.not_configured` failure.
 */
describe("Live clients fail clearly when credentials are missing", () => {
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    saved.ADSPY_USERNAME = process.env.ADSPY_USERNAME;
    saved.ADSPY_PASSWORD = process.env.ADSPY_PASSWORD;
    saved.SCRAPECREATORS_API_KEY = process.env.SCRAPECREATORS_API_KEY;
    delete process.env.ADSPY_USERNAME;
    delete process.env.ADSPY_PASSWORD;
    delete process.env.SCRAPECREATORS_API_KEY;
    _resetAdSpyTokenCache();
  });

  afterEach(() => {
    if (saved.ADSPY_USERNAME !== undefined) process.env.ADSPY_USERNAME = saved.ADSPY_USERNAME;
    if (saved.ADSPY_PASSWORD !== undefined) process.env.ADSPY_PASSWORD = saved.ADSPY_PASSWORD;
    if (saved.SCRAPECREATORS_API_KEY !== undefined)
      process.env.SCRAPECREATORS_API_KEY = saved.SCRAPECREATORS_API_KEY;
  });

  it("AdSpy client throws ExternalAuthError when username/password are blank", async () => {
    const client = createAdSpyClient();
    await expect(
      client.search({
        page: 1,
        siteType: "facebook",
        searches: [{ type: "texts", value: "vitamins", locked: false }],
      }),
    ).rejects.toBeInstanceOf(ExternalAuthError);
  });

  it("AdSpy error message names the missing env vars and never leaks secrets", async () => {
    const client = createAdSpyClient();
    try {
      await client.search({
        page: 1,
        searches: [{ type: "texts", value: "x", locked: false }],
      });
      throw new Error("expected throw");
    } catch (err) {
      const e = err as ExternalAuthError;
      expect(e.message).toContain("ADSPY_USERNAME");
      expect(e.message).toContain("ADSPY_PASSWORD");
    }
  });

  it("ScrapeCreators profile throws ExternalAuthError when the key is blank", async () => {
    const client = createScrapeCreatorsClient();
    await expect(client.getFacebookProfile({ pageId: "100000000001" })).rejects.toBeInstanceOf(
      ExternalAuthError,
    );
  });

  it("ScrapeCreators getActiveAdCount throws ExternalAuthError when the key is blank", async () => {
    const client = createScrapeCreatorsClient();
    await expect(client.getActiveAdCount("987654321")).rejects.toBeInstanceOf(ExternalAuthError);
  });
});
