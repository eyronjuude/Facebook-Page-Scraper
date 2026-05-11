-- Page-cap + resumable-pagination columns. Idempotent so retries are safe.

ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "page_cap" integer;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "next_page_to_process" integer NOT NULL DEFAULT 1;
