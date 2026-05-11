# Future Roadmap

Items intentionally **not** implemented in the MVP but scaffolded so they
can land without re-architecting.

## Multi-user

- Schema already has `users.role` (`admin` / `user`) and
  `users.created_by_user_id` on brands / search jobs / audit / folders.
- Add admin-only `/app/users` page (invite, list, deactivate). Better Auth
  has `disableSignUp` enabled today — flip it off behind an admin-only
  invite flow.

## Analytics dashboard

- `audit_log` + `search_jobs` already capture enough for "searches/day",
  "brands discovered by user", "blacklist churn". A future page can
  aggregate these.

## More sources

- Implement `DiscoverySource` in `lib/sources/<provider>/source.ts`.
- The `brands` table is already source-neutral (`(source, meta_page_id)`
  unique). No schema change needed.

## Pause / resume

- Status enum already includes `paused`.
- MVP transitions: any pre-terminal → `aborted`. No pause yet.
- Future work:
  - Server action `pauseSearchJobAction(id)` — sets status to `paused`
    and stamps `pause_requested_at` (mirroring abort's pattern).
  - Worker polls `paused` status the same way it polls
    `abort_requested_at`. Difference: paused jobs persist
    `pageCursor` / `candidateCursor` so a later `resumeSearchJobAction`
    can pick up exactly where they left off rather than re-running.
  - Sequential gate (`tryClaimSequentialJob`) must be taught that
    `paused` doesn't count as "running" for the gate predicate.
  - UI: Pause / Resume buttons next to Abort in the queue table; status
    badge variant `paused → muted`.
- The current handler is structured so adding pause won't require
  rewriting the pipeline — every loop already has a polling boundary
  for abort that can read both flags.

## Parallel queue scaling

- Today: searches run **sequentially** by design (see
  `docs/queue.md`). The atomic-claim gate in `tryClaimSequentialJob` only
  lets one `adspy.search` job run at a time.
- Future: relax the gate to a per-source concurrency limit (e.g. 3
  concurrent AdSpy searches) and move from the bounded cron processor to
  a standalone worker. Pg-boss handles distributed locking; the only
  business-logic change is replacing `NOT EXISTS (... running)` with a
  count comparison.

## SimilarWeb API

- Today: free-form text on the brand row.
- Future: add a `SimilarwebSource` enrichment adapter (`lib/sources/similarweb`).

## Trello integration

- Env vars are in place (`TRELLO_API_KEY`, `TRELLO_TOKEN`,
  `TRELLO_BOARD_ID`). Use cases: create a card when an AdSpy search fails
  3 times in a row, sync roadmap items.

## CSV export / import

- `BrandsView` has space for an Export CSV button — pipe `listBrands` into
  a route handler that streams CSV.

## Scheduled recurring searches

- Add a `recurring_searches` table and a Vercel Cron route that enqueues
  daily `adspy.search` jobs from it.

## Deduplication review queue

- A future "review" table for brands where ScrapeCreators returned a
  conflicting URL/page name vs AdSpy.

## MCP

- `.mcp.json` documents intended servers (GitHub, Trello, Neon, Vercel).
  Wire as official MCP servers stabilize — credentials always read from
  env, never committed.
