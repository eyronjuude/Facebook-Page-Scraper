-- Add abort tracking columns (idempotent so retries are safe) -----------
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "abort_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "search_jobs"
  ADD COLUMN IF NOT EXISTS "abort_requested_by_user_id" text;--> statement-breakpoint

-- ALTER TABLE ... ADD CONSTRAINT has no IF NOT EXISTS; emulate with a
-- DO block that only adds when the constraint is absent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'search_jobs_abort_requested_by_user_id_users_id_fk'
  ) THEN
    ALTER TABLE "search_jobs"
      ADD CONSTRAINT "search_jobs_abort_requested_by_user_id_users_id_fk"
      FOREIGN KEY ("abort_requested_by_user_id")
      REFERENCES "public"."users"("id")
      ON DELETE set null ON UPDATE no action;
  END IF;
END$$;--> statement-breakpoint

-- Evolve the search_job_status enum additively ---------------------------
-- Drizzle's default codegen drops + recreates the type, which Postgres
-- refuses while the column has a DEFAULT referencing it. Use additive
-- ALTER TYPE instead:
--   * RENAME the unused 'cancelled' label to 'aborted' — same ordinal,
--     no data rewrite, no dependency break.
--   * ADD 'paused' for the future pause/resume feature.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'search_job_status' AND e.enumlabel = 'cancelled'
  ) THEN
    ALTER TYPE "public"."search_job_status" RENAME VALUE 'cancelled' TO 'aborted';
  END IF;
END$$;--> statement-breakpoint

ALTER TYPE "public"."search_job_status" ADD VALUE IF NOT EXISTS 'paused';
