import "@/lib/server-only";
import type { DiscoverySource, SearchPageResult, SourceSearchInput } from "../types";
import { createAdSpyClient, type AdSpyClient } from "./client";
import { normalizeAdSpyResponse } from "./normalize";
import { formatAdSpyDate, type AdSpySearchPayloadInput } from "./types";

/**
 * AdSpy implementation of the source-neutral DiscoverySource. Lives outside
 * the client so the queue can swap sources without touching HTTP code.
 *
 * Tests inject a stub `AdSpyClient` via `createAdSpySource({ client })`
 * instead of toggling a runtime mock-mode flag — there is none.
 */
export interface CreateAdSpySourceOpts {
  /** Stub client for tests. Defaults to the live `createAdSpyClient()`. */
  client?: AdSpyClient;
}

export function createAdSpySource(opts: CreateAdSpySourceOpts = {}): DiscoverySource {
  const client = opts.client ?? createAdSpyClient();
  return {
    name: "adspy",
    async search(input: SourceSearchInput, page: number): Promise<SearchPageResult> {
      const payload = buildAdSpyPayload(input, page);
      const res = await client.search(payload);
      return normalizeAdSpyResponse(res);
    },
  };
}

/**
 * Build the AdSpy /api/ad payload. **Empty optional filters are omitted
 * entirely** — never synthesized into defaults that would narrow the
 * query. A previous draft auto-defaulted `seenBetween` to the last 30
 * days, which silently restricted broad searches; that's gone.
 *
 * Stays inside source code (not a closure) so unit tests can verify it
 * without touching the AdSpy client.
 */
export function buildAdSpyPayload(input: SourceSearchInput, page: number): AdSpySearchPayloadInput {
  const payload: AdSpySearchPayloadInput = {
    page,
    siteType: input.siteType ?? "facebook",
    searches: [
      {
        type: input.searchType ?? "texts",
        value: input.keyword,
        locked: false,
      },
    ],
  };

  // `details: "true"` is on by default; it's the flag that makes AdSpy
  // include the `actor` block we need to extract page IDs. Users can
  // explicitly turn it off via `details: false`, but the default stays
  // on because turning it off breaks normalization.
  if (input.details !== false) payload.details = "true";

  // orderBy: caller-supplied only. AdSpy defaults its own ranking when
  // omitted; we don't second-guess.
  if (input.orderBy) {
    payload.orderBy = input.orderBy as AdSpySearchPayloadInput["orderBy"];
  }

  // Every other filter: include only if the caller provided a non-empty
  // value. Empty/undefined means "no narrowing".
  if (input.language) payload.languages = [input.language];
  if (input.countries?.length) payload.countries = input.countries;
  if (input.mediaType) payload.mediaType = input.mediaType;
  if (input.ageRange) payload.ages = input.ageRange;
  if (input.buttons?.length) payload.buttons = input.buttons;
  if (input.gender) payload.gender = input.gender;

  if (input.seenBetween) {
    payload.seenBetween = [
      formatAdSpyDate(parseIsoDate(input.seenBetween[0])),
      formatAdSpyDate(parseIsoDate(input.seenBetween[1])),
    ];
  }
  if (input.createdBetween) {
    payload.createdBetween = [
      formatAdSpyDate(parseIsoDate(input.createdBetween[0])),
      formatAdSpyDate(parseIsoDate(input.createdBetween[1])),
    ];
  }

  return payload;
}

/**
 * Per the AdSpy docs and the verified Python collector, /api/ad returns
 * up to 10 ads per page. Used by the queue handler to detect a "partial"
 * (= last) page.
 */
export const ADSPY_ADS_PER_PAGE = 10;

/** Parse a YYYY-MM-DD string as a UTC Date (avoids local-tz shifts). */
function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}
