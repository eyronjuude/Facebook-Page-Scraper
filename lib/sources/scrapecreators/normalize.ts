import { differenceInCalendarDays, parse as parseDateFn } from "date-fns";
import type { BrandEnrichment } from "../types";
import type { ScrapeCreatorsProfile } from "./types";

/**
 * Map a ScrapeCreators profile response onto the source-neutral
 * `BrandEnrichment` shape, including the dual page-id model:
 * `metaPageId` stays as the caller's AdSpy id; `metaAdLibraryPageId` is the
 * canonical Meta id pulled from `profile.adLibrary.pageId`.
 */
export function normalizeProfile(
  metaPageId: string,
  profile: ScrapeCreatorsProfile,
): BrandEnrichment {
  // `success === false` means SC failed to resolve the page; treat as empty.
  if (profile.success === false) {
    return {
      metaPageId,
      metaAdLibraryPageId: null,
      pageName: null,
      facebookPageUrl: null,
      pageCreationDate: null,
      metaPageAgeDays: null,
      activeAdsCount: null,
      raw: profile as Record<string, unknown>,
    };
  }

  const isoDate = parseCreationDate(profile.creationDate);
  const canonical = profile.adLibrary?.pageId;

  return {
    metaPageId,
    metaAdLibraryPageId: canonical == null ? null : String(canonical),
    pageName: profile.name ?? null,
    facebookPageUrl: profile.url ?? profile.profileUrl ?? null,
    pageCreationDate: isoDate,
    metaPageAgeDays: isoDate ? differenceInCalendarDays(new Date(), new Date(isoDate)) : null,
    // The profile endpoint does NOT carry active-ad count — that comes from
    // the adLibrary/company/ads endpoint (phase 2). Left null on purpose.
    activeAdsCount: null,
    raw: profile as Record<string, unknown>,
  };
}

/**
 * ScrapeCreators returns dates like "November 25, 2022". The Python collector
 * tries this list of formats — we mirror it exactly.
 */
const DATE_FORMATS = [
  "MMMM d, yyyy", // November 25, 2022
  "MMMM yyyy", // November 2022
  "yyyy-MM-dd",
  "d MMMM yyyy", // 25 November 2022
  "MMM d, yyyy", // Nov 25, 2022
];

export function parseCreationDate(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  for (const fmt of DATE_FORMATS) {
    const d = parseDateFn(trimmed, fmt, new Date());
    if (!Number.isNaN(d.getTime())) return formatLocalIsoDate(d);
  }
  const fallback = Date.parse(trimmed);
  return Number.isFinite(fallback) ? formatLocalIsoDate(new Date(fallback)) : null;
}

/**
 * Format a Date as `YYYY-MM-DD` using LOCAL components, not UTC. Using
 * `toISOString()` here shifted the date by one in timezones east of UTC
 * (e.g. UTC+8 turns Nov 25 midnight into Nov 24 16:00 UTC, ISO-sliced as
 * "2022-11-24"). The values we parse are calendar dates ("November 25,
 * 2022"), not instants, so they must not move with timezone.
 */
function formatLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
