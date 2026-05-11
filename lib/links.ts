/**
 * Centralized external-link constructors. NEVER scatter URL templates across
 * components — change them here only. Facebook URL formats can shift; revisit
 * when ScrapeCreators returns canonical URLs.
 */

/** Construct a best-effort public Facebook page URL from a numeric page ID.
 *  TODO: prefer ScrapeCreators' returned canonical URL when available. */
export function facebookPageUrl(pageIdOrUsername: string): string {
  if (!pageIdOrUsername) return "";
  // Numeric IDs work via facebook.com/<id>; usernames also work the same way.
  return `https://www.facebook.com/${encodeURIComponent(pageIdOrUsername)}`;
}

/** Meta Ad Library URL filtered to a single page's active ads worldwide.
 *  TODO: verify `view_all_page_id` is still the canonical query param. */
export function adLibraryUrl(pageId: string): string {
  if (!pageId) return "";
  const params = new URLSearchParams({
    active_status: "active",
    ad_type: "all",
    country: "ALL",
    view_all_page_id: pageId,
  });
  return `https://www.facebook.com/ads/library/?${params.toString()}`;
}
