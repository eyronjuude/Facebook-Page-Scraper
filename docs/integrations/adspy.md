# AdSpy integration

References:

- Public docs: <https://gitlab.com/adspy/API>
- **Authoritative**: the team's verified Python collector at
  `Projects/Ad Lookup Tool/ad-lookup-tool/src/ad_monitor/collectors/adspy.py`.
  When the public docs and live behavior disagree, this codebase mirrors
  the Python collector.

## Authentication

```
POST https://api.adspy.com/api/token
Content-Type: application/x-www-form-urlencoded

username=<email>
password=<password>
grant_type=password
```

Token TTL defaults to **86400 seconds (24h)**. Cached in-process; refreshed
300s before expiry. **AdSpy account needs an API subscription** on top of
the regular plan. `_resetAdSpyTokenCache()` is exported for tests.

## Search

```
POST https://api.adspy.com/api/ad
Authorization: Bearer <token>
Content-Type: application/json
```

Returns up to **10 ads per page**. Pagination via `page` (1-indexed).
Stop when an empty `ads` array is returned.

## Live request quirks (verified, not in public docs)

1. **`details: "true"` is the literal STRING**. The API rejects boolean `true`
   on the JSON wire. Schema enforces `z.literal("true")`.
2. **`languages` is plural** — `["eng"]`, not `lang: "eng"`. ISO 639-3 codes.
3. **Date format `%d-%b-%Y` with leading zero stripped** — `"8-Apr-2018"`,
   not `"08-Apr-2018"`. `formatAdSpyDate()` in `types.ts` produces it.
4. **Default `seenBetween` is the last 30 days** — added automatically when
   the caller doesn't supply one. Matches the verified Python default.
5. **Response shape**: AdSpy returns either a bare array of ads or a
   wrapping object `{ ads: [], data: [] }`. The zod schema accepts both;
   `extractAds()` peels the array out.

## Normalization

`normalizeAdSpyResponse` extracts page identity from:

1. **`ad.actor.userId`** (verified primary path), then
2. `ad.actor.user_id`, then
3. `ad.page_id`, then
4. `ad.user_id`.

Page name from `ad.actor.name` / `ad.actor.username`. Engagement counts
live under `ad.snapshot.{likeNum, loveNum, hahaNum, wowNum, sadNum, angryNum, commentsNum, shareNum}` — sum the reaction `*Num` fields when you
need a total. Creative URL: `ad.mainAttachment.url` (preferred) → `ad.link` → `ad.url`.

**`adLibraryUrl` and `activeAdsCount` are NOT populated at this stage** —
AdSpy's page ID is in a different namespace than Meta's Ad Library. Those
fields are filled by ScrapeCreators enrichment (see
[scrapecreators.md](./scrapecreators.md)).

## Rate limiting

- Built-in retry with exponential backoff (`fetchWithRetry`).
- Recommend a `>= 500ms` delay between page fetches when paginating
  manually (the Python collector uses `ADSPY_RATE_LIMIT_DELAY=0.5`).

## Testing

There is **no runtime mock mode**. Tests instead inject a stub
`AdSpyClient` via `createAdSpySource({ client })`. Static fixtures live
under [`tests/fixtures/`](../../tests/fixtures/) (e.g.
`adspy-response.json`) and mirror the live wrapper-object shape with
`actor.userId` + `snapshot.*Num` populated. Runtime code may not import
from that directory — enforced by `tests/unit/no-runtime-fixtures.test.ts`.

If live credentials are missing at job time the client throws
`ExternalAuthError`, surfaced on the History page as
`external.auth.not_configured` with the missing variable names listed in
the job notes.
