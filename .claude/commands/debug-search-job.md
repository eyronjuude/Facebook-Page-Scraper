---
description: Given a search job ID, surface its status, events, and likely failure source.
---

For job id `${1:id}`:

1. Read the row from `search_jobs` (status, error*code, error_message,
   notes, duration_ms, progress*\*).
2. Read the last ~50 events from `search_job_events` (level, code, message).
3. Cross-reference with `lib/queue/handlers.ts` to identify which branch
   would emit the observed `code`.
4. If `errorCode = external.auth`: check `ADSPY_USERNAME/PASSWORD` env.
5. If `errorCode = external.rate_limit`: check `MAX_ADSPY_PAGES_PER_SEARCH`
   and recent submission cadence.
6. If `partial_completion` in notes: enrichment likely failed; check
   `enrich.failed` events for affected page IDs.
7. Summarize root cause + suggested next action. Do not retry the job
   without user confirmation.
