import { z } from "zod";

/**
 * ScrapeCreators schemas. Verified against the team's Python collector at
 * `Projects/Ad Lookup Tool/ad-lookup-tool/src/ad_monitor/collectors/scrapecreators.py`.
 *
 * Critical quirks:
 *  - `response.success` flag: falsy = failure, bail.
 *  - `response.creationDate` is a HUMAN-READABLE string (`"November 25, 2022"`),
 *    not ISO. Parse with multiple formats.
 *  - `response.adLibrary.pageId` is the canonical Meta Ad Library page ID,
 *    distinct from AdSpy's page_id. Absent block = page has never advertised.
 */
export const ScrapeCreatorsProfile = z
  .object({
    success: z.boolean().optional(),
    id: z.union([z.string(), z.number()]).optional(),
    pageId: z.union([z.string(), z.number()]).optional(),
    name: z.string().nullish(),
    url: z.string().nullish(),
    profileUrl: z.string().nullish(),
    username: z.string().nullish(),
    likes: z.number().nullish(),
    followers: z.number().nullish(),
    /** Human-readable date string like "November 25, 2022". */
    creationDate: z.string().nullish(),
    category: z.string().nullish(),
    about: z.string().nullish(),
    /** When the page has ever been in the Ad Library, this block exists. */
    adLibrary: z
      .object({
        pageId: z.union([z.string(), z.number()]).nullish(),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough();
export type ScrapeCreatorsProfile = z.infer<typeof ScrapeCreatorsProfile>;

/** Response from `/v1/facebook/adLibrary/company/ads?pageId=...&status=ACTIVE`. */
export const ScrapeCreatorsActiveAdsResponse = z
  .object({
    success: z.boolean().optional(),
    /** Top-level integer; caps around 50,000 in practice. */
    searchResultsCount: z.number().nullish(),
  })
  .passthrough();
export type ScrapeCreatorsActiveAdsResponse = z.infer<typeof ScrapeCreatorsActiveAdsResponse>;
