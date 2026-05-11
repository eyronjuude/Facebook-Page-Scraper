import { z } from "zod";

export const SiteTypeSchema = z.enum(["facebook", "instagram"]);
export const SearchTypeSchema = z.enum([
  "texts",
  "advertisers",
  "urls",
  "lp_urls",
  "comments",
  "page_text",
]);
export const MediaTypeSchema = z.enum(["video", "photo"]);
export const OrderBySchema = z.enum([
  "created_on_asc",
  "total_likes",
  "total_loves",
  "total_hahas",
  "total_wows",
  "total_sads",
  "total_angrys",
  "total_shares",
]);

/** ISO YYYY-MM-DD tuple validated as start <= end. */
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");
const IsoDateRange = z.tuple([IsoDate, IsoDate]).refine(([a, b]) => a <= b, "start must be <= end");

const emptyToUndef = z.literal("").transform(() => undefined);

/**
 * Form fields registered with react-hook-form on number inputs arrive as
 * strings ("" when empty, "25" when set). `z.coerce.number().optional()`
 * misbehaves here because `coerce` runs BEFORE optional and turns `""`
 * into `NaN`, which then fails `min(18)`. Preprocess fixes it: strip
 * empty/whitespace strings to `undefined` first, then run the numeric
 * pipeline. Result is `number | undefined`.
 */
const OptionalAgeField = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return undefined;
    if (typeof v === "string" && v.trim() === "") return undefined;
    return v;
  },
  z.coerce
    .number({ invalid_type_error: "Age must be a number" })
    .int("Age must be a whole number")
    .min(18, "Age must be at least 18")
    .max(64, "Age must be at most 64")
    .optional(),
);

/**
 * Page cap input. Same preprocess pattern — empty/whitespace coerces to
 * `undefined` so an empty form field is valid (no cap). When provided,
 * must be a positive integer; rejects 0, negatives, decimals, non-numeric
 * with explicit messages.
 */
const OptionalPageCapField = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return undefined;
    if (typeof v === "string" && v.trim() === "") return undefined;
    return v;
  },
  z.coerce
    .number({ invalid_type_error: "Page cap must be a number" })
    .int("Page cap must be a whole number")
    .positive("Page cap must be at least 1")
    .max(10_000, "Page cap is unreasonably large; remove it to run uncapped instead")
    .optional(),
);

export const SearchSubmissionSchema = z
  .object({
    keyword: z.string().min(1, "Keyword required").max(200),
    /** ISO 639-2/B 3-letter code (e.g. `eng`, `fre`). */
    language: z.string().length(3).optional().or(emptyToUndef),
    siteType: SiteTypeSchema.default("facebook"),
    searchType: SearchTypeSchema.default("texts"),
    countries: z.array(z.string().length(2)).default([]),
    mediaType: MediaTypeSchema.optional(),
    /** Audience age (AdSpy `ages`), 18..64. Both fields are optional. */
    ageMin: OptionalAgeField,
    ageMax: OptionalAgeField,
    orderBy: OrderBySchema.optional(),
    details: z.coerce.boolean().default(true),
    /** AdSpy ad-creation window, ISO YYYY-MM-DD inclusive. */
    createdBetween: IsoDateRange.optional(),
    /** AdSpy ad-seen window, ISO YYYY-MM-DD inclusive. */
    seenBetween: IsoDateRange.optional(),
    /**
     * Optional per-job AdSpy page cap. Empty → paginate until AdSpy
     * exhausts. When provided, must be a positive integer.
     */
    pageCap: OptionalPageCapField,
    notes: z.string().max(2000).optional(),
    folderId: z.string().uuid().optional().or(emptyToUndef),
    newFolderName: z.string().max(100).optional(),
  })
  // Audience age range — fully optional, but AdSpy only models `[min]` or
  // `[min, max]`. Valid combinations:
  //   - neither set → AdSpy `ages` omitted
  //   - min only    → AdSpy `ages: [min]`        (= ≥ min)
  //   - both set    → AdSpy `ages: [min, max]`
  // Max-only is invalid (no AdSpy mapping); show inline error when the user
  // sets max without min.
  .refine((v) => !(v.ageMax != null && v.ageMin == null), {
    message: "Set a minimum age (or both min and max) — max-only isn't supported by AdSpy",
    path: ["ageMin"],
  })
  .refine((v) => v.ageMin == null || v.ageMax == null || v.ageMin <= v.ageMax, {
    message: "Min age must be ≤ max age",
    path: ["ageMax"],
  });

export type SearchSubmission = z.infer<typeof SearchSubmissionSchema>;

export const FolderCreateSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});
export const FolderRenameSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
});
export const FolderDeleteSchema = z.object({
  id: z.string().uuid(),
  cascade: z.boolean().default(false),
});

export const BrandMoveSchema = z.object({
  brandId: z.string().uuid(),
  folderId: z.string().uuid().nullable(),
});
export const BrandUpdateSimilarwebSchema = z.object({
  brandId: z.string().uuid(),
  text: z.string().max(5000).nullable(),
});
export const BrandDeleteSchema = z.object({
  brandId: z.string().uuid(),
  alsoBlacklist: z.boolean().default(false),
  reason: z.string().max(500).optional(),
});
export const BrandRefetchSchema = z.object({ brandId: z.string().uuid() });

export const BlacklistRemoveSchema = z.object({ id: z.string().uuid() });
