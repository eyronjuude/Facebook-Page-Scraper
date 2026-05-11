-- Search-completeness columns on search_jobs. All additive + idempotent so
-- this migration is safe to retry. None of these have NOT NULL constraints
-- that could fail against existing rows — DEFAULTs apply on backfill.

ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "total_ads_seen" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "total_candidate_ids_extracted" integer NOT NULL DEFAULT 0;--> statement-breakpoint

ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "reached_last_page" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "stopped_due_to_max_pages" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "stopped_due_to_abort" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "stopped_due_to_error" boolean NOT NULL DEFAULT false;
