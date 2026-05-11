# ScrapeCreators integration

References:

- Public docs: <https://docs.scrapecreators.com/>
- Facebook API page: <https://scrapecreators.com/facebook-api>
- OpenAPI: <https://docs.scrapecreators.com/v1/facebook/profile/openapi.json>
- **Authoritative**: `Projects/Ad Lookup Tool/ad-lookup-tool/src/ad_monitor/collectors/scrapecreators.py`.

## Authentication

`x-api-key: <SCRAPECREATORS_API_KEY>` header on every request. GET-only.
Send `Content-Type: application/json` even though it's a GET — the live
client does and it doesn't hurt.

## The dual page-ID model (critical)

AdSpy stores **user-style** page IDs that are **not** the same namespace
as Meta's Ad Library page IDs. The Ad Library's `searchResultsCount`
endpoint silently returns 0 for the wrong namespace, so the brand row
needs to track BOTH:

- `brands.meta_page_id` — AdSpy's user-style id (what the discovery
  source returned).
- `brands.meta_ad_library_page_id` — the canonical Meta Ad Library id,
  resolved from `profile.adLibrary.pageId` during enrichment. Null means
  the page has never advertised → active count is 0 by definition.

Always derive `brands.ad_library_url` from `meta_ad_library_page_id`,
never from `meta_page_id`.

## Two-phase enrichment (verified flow)

### Phase 1 — profile

```
GET /v1/facebook/profile?url=https://www.facebook.com/<adspy_page_id>
```

**Pass `url=`, NOT `pageId=`.** The endpoint resolves either a URL or a
username; the verified client always sends URL.

Response shape (fields we depend on):

| Field                | Type    | Notes                                                             |
| -------------------- | ------- | ----------------------------------------------------------------- |
| `success`            | boolean | Falsy = SC failed to resolve. Treat as empty enrichment.          |
| `name`               | string  | Page name.                                                        |
| `url` / `profileUrl` | string  | Canonical Facebook URL.                                           |
| `creationDate`       | string  | **Human-readable** — `"November 25, 2022"`. NOT ISO.              |
| `adLibrary.pageId`   | string  | **Canonical Meta Ad Library id**. Absent = page never advertised. |

`parseCreationDate()` in `normalize.ts` tries `MMMM d, yyyy`, `MMMM yyyy`,
`yyyy-MM-dd`, `d MMMM yyyy`, `MMM d, yyyy` — the same list as the Python
collector.

### Phase 2 — active-ad count

Only if Phase 1 returned `adLibrary.pageId`:

```
GET /v1/facebook/adLibrary/company/ads?pageId=<canonical>&status=ACTIVE
```

Read `response.searchResultsCount` (integer). Single call, no pagination.
The count caps around 50,000 in practice — fine for any "≥N active ads"
gating since the cap doesn't bite.

If `adLibrary` was absent in Phase 1, **write `activeAdsCount = 0`
directly** and skip Phase 2 — saves an API call and is correct.

## Other endpoints (scaffolded, not wired)

- `/v1/facebook/post/comments` — paginated by `cursor`, returns
  `{ success, comments[], has_next_page, cursor }`. The Python tool uses
  this for 24h engagement gating; out of MVP scope here.
- `/v1/facebook/profile/posts`, `…/reels`, `…/photos`, `…/events`,
  `/v1/facebook/post` — not implemented; add via a new client method +
  normalizer when needed.

## Error mapping

The HTTP wrapper maps:

- 401/403 → `ExternalAuthError`
- 429 → `ExternalRateLimitError` (respects `Retry-After`)
- 400/422 → `ExternalValidationError`
- 5xx + timeouts → `ExternalServiceError`

`refetchBrand` and the queue enricher treat Phase 2 as best-effort: if
the active-ad-count call fails, Phase 1 data still lands and `activeAdsCount`
stays null until the next refetch.
