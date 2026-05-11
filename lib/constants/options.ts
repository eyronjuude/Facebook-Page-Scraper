/**
 * Selectable options for the search form. Each entry stores the AdSpy code
 * (submitted verbatim) and the human-readable display label. UI renders
 * them as `Label (code)` with the code in monospace.
 */

export interface CodeOption<T extends string = string> {
  value: T;
  label: string;
}

export const SEARCH_TYPE_OPTIONS = [
  { value: "texts", label: "Text" },
  { value: "advertisers", label: "Advertisers" },
  { value: "urls", label: "URLs" },
  { value: "lp_urls", label: "Landing Page URLs" },
  { value: "comments", label: "Comments" },
  { value: "page_text", label: "Page Text" },
] as const satisfies readonly CodeOption[];

export const ORDER_BY_OPTIONS = [
  { value: "created_on_asc", label: "Created On Ascending" },
  { value: "total_likes", label: "Total Likes" },
  { value: "total_loves", label: "Total Loves" },
  { value: "total_hahas", label: "Total Hahas" },
  { value: "total_wows", label: "Total Wows" },
  { value: "total_sads", label: "Total Sads" },
  { value: "total_angrys", label: "Total Angrys" },
  { value: "total_shares", label: "Total Shares" },
] as const satisfies readonly CodeOption[];

export const SITE_TYPE_OPTIONS = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
] as const satisfies readonly CodeOption[];

export const MEDIA_TYPE_OPTIONS = [
  { value: "video", label: "Video" },
  { value: "photo", label: "Photo" },
] as const satisfies readonly CodeOption[];

export type SearchTypeCode = (typeof SEARCH_TYPE_OPTIONS)[number]["value"];
export type OrderByCode = (typeof ORDER_BY_OPTIONS)[number]["value"];
export type SiteTypeCode = (typeof SITE_TYPE_OPTIONS)[number]["value"];
export type MediaTypeCode = (typeof MEDIA_TYPE_OPTIONS)[number]["value"];
