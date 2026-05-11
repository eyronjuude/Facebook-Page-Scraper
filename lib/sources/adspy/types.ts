import { z } from "zod";

/**
 * AdSpy API request/response schemas.
 *
 * Verified against the team's working Python collector at
 * `Projects/Ad Lookup Tool/ad-lookup-tool/src/ad_monitor/collectors/adspy.py`.
 * Where the public docs and live behavior diverge, this file mirrors live.
 *
 * Notable quirks (see docs/integrations/adspy.md):
 *  - `details` is the literal STRING `"true"`, not a boolean.
 *  - `languages` is a plural array of ISO 639-3 codes (docs say `lang`).
 *  - date format is `%d-%b-%Y` with leading zero stripped (`8-Apr-2018`).
 *  - page IDs travel under `actor.userId`, not `ad.page.id`.
 */

export const AdSpySiteType = z.enum(["facebook", "instagram"]);
export const AdSpyMediaType = z.enum(["video", "photo"]);
export const AdSpyGender = z.enum(["male", "female"]);
export const AdSpySearchType = z.enum([
  "texts",
  "advertisers",
  "urls",
  "lp_urls",
  "comments",
  "page_text",
]);
export const AdSpyOrderBy = z.enum([
  "created_on_asc",
  "total_likes",
  "total_loves",
  "total_hahas",
  "total_wows",
  "total_sads",
  "total_angrys",
  "total_shares",
]);

export const AdSpySearchTerm = z.object({
  type: AdSpySearchType,
  value: z.string().min(1),
  locked: z.boolean().default(false),
});

/** AdSpy date strings: `%d-%b-%Y` with leading-zero stripped, e.g. `8-Apr-2018`. */
export const AdSpyDateString = z
  .string()
  .regex(/^\d{1,2}-[A-Za-z]{3}-\d{4}$/, "AdSpy date must look like `8-Apr-2018`");

export const AdSpySearchPayload = z.object({
  siteType: AdSpySiteType.optional(),
  gender: AdSpyGender.optional(),
  ages: z.array(z.number().int().min(18).max(64)).max(2).optional(),
  dailyLikes: z.array(z.number().int().min(0)).max(2).optional(),
  totalLikes: z.array(z.number().int().min(0)).max(2).optional(),
  mediaType: AdSpyMediaType.optional(),
  createdBetween: z.tuple([AdSpyDateString, AdSpyDateString]).optional(),
  seenBetween: z.tuple([AdSpyDateString, AdSpyDateString]).optional(),
  affNetwork: z.string().optional(),
  affId: z.string().optional(),
  offerId: z.string().optional(),
  username: z.string().optional(),
  userId: z.string().optional(),
  /** Plural array. The public docs' singular `lang` is wrong / inconsistent. */
  languages: z.array(z.string().length(3)).optional(),
  tech: z.array(z.number().int()).optional(),
  buttons: z.array(z.string()).optional(),
  countries: z.array(z.string().length(2)).optional(),
  orderBy: AdSpyOrderBy.optional(),
  page: z.number().int().min(1).default(1),
  searches: z.array(AdSpySearchTerm).optional(),
  /** Literal string `"true"`. AdSpy rejects boolean true on the JSON wire. */
  details: z.literal("true").optional(),
});
export type AdSpySearchPayloadInput = z.input<typeof AdSpySearchPayload>;
export type AdSpySearchPayloadParsed = z.output<typeof AdSpySearchPayload>;

/** `ad.actor` block — where page identity actually lives. */
export const AdSpyActor = z
  .object({
    userId: z.union([z.number(), z.string()]).nullish(),
    user_id: z.union([z.number(), z.string()]).nullish(),
    name: z.string().nullish(),
    username: z.string().nullish(),
    profilePicture: z.string().nullish(),
  })
  .passthrough();
export type AdSpyActor = z.infer<typeof AdSpyActor>;

/** `ad.snapshot` engagement counters. */
export const AdSpySnapshot = z
  .object({
    likeNum: z.number().nullish(),
    loveNum: z.number().nullish(),
    hahaNum: z.number().nullish(),
    wowNum: z.number().nullish(),
    sadNum: z.number().nullish(),
    angryNum: z.number().nullish(),
    commentsNum: z.number().nullish(),
    shareNum: z.number().nullish(),
  })
  .passthrough();
export type AdSpySnapshot = z.infer<typeof AdSpySnapshot>;

export const AdSpyMainAttachment = z.object({ url: z.string().nullish() }).passthrough();

export const AdSpyAd = z
  .object({
    id: z.union([z.number(), z.string()]).optional(),
    ad_id: z.union([z.number(), z.string()]).optional(),
    page_id: z.union([z.number(), z.string()]).nullish(),
    user_id: z.union([z.number(), z.string()]).nullish(),
    actor: AdSpyActor.nullish(),
    snapshot: AdSpySnapshot.nullish(),
    mainAttachment: AdSpyMainAttachment.nullish(),
    text: z.string().nullish(),
    ad_text: z.string().nullish(),
    body: z.string().nullish(),
    link: z.string().nullish(),
    url: z.string().nullish(),
    image: z.union([z.string(), z.array(z.string())]).nullish(),
    images: z.array(z.string()).nullish(),
    media_url: z.string().nullish(),
    createdOn: z.string().nullish(),
    created_on: z.string().nullish(),
    first_seen: z.string().nullish(),
    seen_on: z.string().nullish(),
    total_likes: z.number().nullish(),
    page_category: z.string().nullish(),
    category: z.string().nullish(),
    page_image: z.string().nullish(),
    profile_image: z.string().nullish(),
    page_name: z.string().nullish(),
    advertiser_name: z.string().nullish(),
  })
  .passthrough();
export type AdSpyAd = z.infer<typeof AdSpyAd>;

/**
 * AdSpy /api/ad returns either a bare array or a wrapping object (the Python
 * tool handles both). We accept both and normalize downstream.
 */
export const AdSpySearchResponse = z.union([
  z.array(AdSpyAd),
  z
    .object({
      ads: z.array(AdSpyAd).optional(),
      data: z.array(AdSpyAd).optional(),
      page: z.number().optional(),
      total: z.number().optional(),
    })
    .passthrough(),
]);
export type AdSpySearchResponse = z.infer<typeof AdSpySearchResponse>;

export const AdSpyTokenResponse = z.object({
  access_token: z.string(),
  token_type: z.string().optional(),
  /** Seconds. Live tokens default to 86400 (24h). */
  expires_in: z.number().optional(),
});
export type AdSpyTokenResponse = z.infer<typeof AdSpyTokenResponse>;

/** Helper consumers use to peel the array out regardless of response shape. */
export function extractAds(res: AdSpySearchResponse): AdSpyAd[] {
  if (Array.isArray(res)) return res;
  return res.ads ?? res.data ?? [];
}

/** Format a JS Date as AdSpy's `%d-%b-%Y` with leading zero stripped. */
export function formatAdSpyDate(d: Date): string {
  const day = d.getUTCDate(); // not zero-padded
  const month = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ][d.getUTCMonth()]!;
  return `${day}-${month}-${d.getUTCFullYear()}`;
}
