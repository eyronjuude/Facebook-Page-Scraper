/**
 * Source-neutral contracts every brand-discovery adapter must satisfy.
 * Adding a future source (e.g. PiPiAds, MagicAds) means implementing this
 * interface — no business-logic changes required.
 */

/**
 * A candidate page-ID discovered by a source (e.g. AdSpy). Brand details
 * (name, URL, page creation date, active-ad count) are NOT populated here —
 * those come from a separate enrichment pass against ScrapeCreators, which
 * is the source of truth for brand info. The optional `fallback*` fields
 * carry whatever lean context the discovery source happened to surface,
 * used ONLY when SC enrichment fails so the brand row isn't empty.
 */
export interface DiscoveredBrand {
  /** Page ID returned by the discovery source (AdSpy's user-style id). */
  metaPageId: string;
  source: string;
  /** Best-effort name from the discovery source. SC overrides when available. */
  fallbackPageName?: string | null;
  /** Best-effort URL from the discovery source. SC overrides when available. */
  fallbackFacebookPageUrl?: string | null;
  /** Provider-specific extras kept for debugging; never trusted by business logic. */
  raw?: Record<string, unknown>;
}

export interface SearchPageResult {
  brands: DiscoveredBrand[];
  /** Total ads returned by this page request — used to decide whether to keep paginating. */
  rawAdsCount: number;
  /** Provider-specific cursor/next-page marker, if any. */
  nextCursor?: string | null;
}

export interface DiscoverySource {
  readonly name: string;
  search(input: SourceSearchInput, page: number): Promise<SearchPageResult>;
}

export interface SourceSearchInput {
  keyword: string;
  language?: string;
  siteType?: "facebook" | "instagram";
  searchType?: "texts" | "advertisers" | "urls" | "lp_urls" | "comments" | "page_text";
  countries?: string[];
  mediaType?: "video" | "photo";
  /**
   * Audience age range, mirroring AdSpy semantics: `[min]` = min and above,
   * `[min, max]` = bounded. Adapters that don't model age silently ignore.
   */
  ageRange?: [number] | [number, number];
  buttons?: string[];
  orderBy?: string;
  /** Date ranges are ISO YYYY-MM-DD inclusive. Source adapters convert to
   *  their own wire format (e.g. AdSpy's `8-Apr-2018`) inside the client. */
  createdBetween?: [string, string];
  seenBetween?: [string, string];
  gender?: "male" | "female";
  details?: boolean;
}

export interface BrandEnrichment {
  /** Page identity from the original discovery source (e.g. AdSpy's user-style ID). */
  metaPageId: string;
  /**
   * Canonical Meta Ad Library page ID, distinct from `metaPageId` because
   * AdSpy stores user-style IDs that don't match the Ad Library namespace.
   * Sourced from `profile.adLibrary.pageId`. Null = page has never advertised.
   */
  metaAdLibraryPageId?: string | null;
  pageName?: string | null;
  facebookPageUrl?: string | null;
  pageCreationDate?: string | null;
  metaPageAgeDays?: number | null;
  activeAdsCount?: number | null;
  raw?: Record<string, unknown>;
}

export interface EnrichmentSource {
  readonly name: string;
  enrichByPageId(pageId: string): Promise<BrandEnrichment>;
}
