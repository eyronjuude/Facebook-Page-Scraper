# Queue

## Why pg-boss

pg-boss stores jobs in the same Postgres database. No extra service to run
in the MVP, and the queue inherits Postgres durability + advisory-locking.

## Topology

```
[User submits search]
        │
        ▼
submitSearch (server action)
   ├─ creates search_jobs row (status=queued)
   └─ enqueues pg-boss adspy.search job (singletonKey=searchJobId)
        │
        ▼
Vercel Cron (every 2 min)  ──► /api/cron/process-queue  ──► processQueueBounded
                                                              │
                                                              ▼
                                                  handleAdspySearch
                                                  └─ paginates AdSpy
                                                     ├─ filters blacklisted
                                                     ├─ upserts brands
                                                     ├─ enriches via SC
                                                     └─ writes events
```

## Pipeline (AdSpy → SC → Brand)

The brand-discovery pipeline runs SC as the source of truth for brand
details. AdSpy is used **only to enumerate candidate Meta page IDs**.

```
For each AdSpy page (1..MAX_ADSPY_PAGES_PER_SEARCH):
  candidates = extract_meta_page_ids(adspy_response)
  for id in candidates:
    if abort_requested: stop, mark aborted, persist partial progress
    if blacklisted(id): log skip, continue
    enrichment = scrapecreators.profile(id)
                ├─ creationDate, name, URL
                ├─ adLibrary.pageId (canonical Meta id)
                └─ if has adLibrary block:
                   active_ad_count = scrapecreators.adLibrary.companyAds(...)
    if enrichment failed:
      log enrich.failed
      fallback-write a minimal row from AdSpy `actor` data
                (so per-brand refetch can retry SC later)
    else:
      upsert brand from enrichment
```

Per-candidate outcomes are emitted as `search_job_events` codes:

| Code                | Meaning                                          |
| ------------------- | ------------------------------------------------ |
| `search.page`       | One AdSpy page fetched, N candidates extracted   |
| `blacklist.skipped` | Candidate ID is on the blacklist                 |
| `enrich.failed`     | SC failed; fallback row written                  |
| `candidate.failed`  | Pipeline blew up for this candidate (unexpected) |
| `search.complete`   | Job finished                                     |
| `search.aborted`    | User cancellation observed; partial state kept   |

## Cancellation (abort)

The job status enum supports `queued | running | completed | failed | aborted | paused`.
`paused` is reserved for the future pause/resume feature — see roadmap.

Abort flow:

1. **User clicks Abort** on the queue page row.
2. Server action calls `requestAbort({ id })`:
   - If status is `queued` → transitions atomically to `aborted`. The job
     never runs.
   - If status is `running` → stamps `abort_requested_at`. Worker observes
     this poll between pages and between candidates, stops gracefully,
     persists partial progress, marks the job `aborted`.
   - Terminal statuses → no-op, UI just refreshes.
3. Aborted jobs **appear in history** with summary notes
   (`aborted_before_start` or `aborted found=N skipped_blacklisted=…`).

Worker checks `isAbortRequested(id)` at two boundaries:

- Between AdSpy page fetches (worst-case delay = one AdSpy page).
- Between candidate IDs inside a page (worst-case delay = one SC call).

Either boundary is fast enough that abort feels responsive in practice.

## Sequential execution (MVP)

Brand-discovery searches run **one at a time**. Two layers enforce this:

1. **Application layer** — at handler start, `tryClaimSequentialJob(id)`
   runs an atomic Postgres UPDATE that transitions `queued → running`
   only if no other row has `status='running'`. The predicate sits inside
   the UPDATE so the check and transition can't race against another
   worker.
2. **Queue layer** — when the claim fails, the handler throws
   `DeferredJob`. The processor catches that, completes the current
   pg-boss record (so the retry counter isn't burnt), and re-enqueues
   the same job with `startAfter` 15 seconds. Repeats until the running
   job finishes.

When a search completes, the handler calls `enqueueAdspySearchKickoff()`
which looks for any `queued` row and immediately re-enqueues it, so the
next search starts within seconds rather than waiting for the cron tick.

`submitSearch` (server action) also schedules a one-shot
`processQueueBounded()` via Next's `after()` so dev users don't need to
manually trigger the cron route for the first job in a chain.

Parallel processing is on the [future roadmap](./future-roadmap.md). When
we get there, the gate above relaxes to a per-source semaphore.

## Bounded processing

The cron route is the public entry point. It must finish well within
Vercel's per-invocation cap. `processQueueBounded` stops when:

- `QUEUE_PROCESS_MAX_JOBS` jobs are processed (default 25),
- `QUEUE_PROCESS_MAX_MS` elapses (default 50s, leaving room for cleanup),
- the queue is empty.

If anything remains, the next cron tick picks it up. **We never start a
long-lived worker inside Next.js / Vercel runtime.**

For higher throughput, run `bun run queue:work` as a standalone process
(or move to a dedicated worker on Render/Railway). The same handlers run
unchanged.

## Search stopping conditions

To avoid runaway searches:

- Hard cap: `MAX_ADSPY_PAGES_PER_SEARCH` (default 5).
- AdSpy returns zero ads → stop.
- Two consecutive empty pages → stop.
- Repeated rate-limit errors → record `external.rate_limit`, break enrichment loop.

Each stop reason is logged into `search_job_events` and reflected in
`search_jobs.notes` (`found=… skipped_blacklisted=… partial_completion`).

## Idempotency

- `adspy.search` is enqueued with `singletonKey=searchJobId` so duplicate
  triggers don't run the same search twice.
- `brand.refetch` is keyed by `refetch:<brandId>`.
- Brand upserts use `(source, meta_page_id)` unique index.

## Retry policy

pg-boss default: `retryLimit=3`, exponential backoff. Permanent failures
land in the `pgboss.archive` table and the corresponding `search_jobs` row
is marked `status=failed`.

## Failure modes & notes

| Cause                          | `errorCode`           |
| ------------------------------ | --------------------- |
| AdSpy auth invalid             | `external.auth`       |
| AdSpy 4xx validation           | `external.validation` |
| AdSpy 429 rate-limit           | `external.rate_limit` |
| AdSpy 5xx or network           | `external.service`    |
| ScrapeCreators enrichment fail | (logged per-brand)    |
| Unhandled                      | `unknown`             |
