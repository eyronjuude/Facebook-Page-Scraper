import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { folders } from "./folders";

/**
 * Job lifecycle states. The enum is intentionally open-ended — adding new
 * states (e.g. `retrying`, `pending-review`) only requires a migration with
 * `ALTER TYPE ... ADD VALUE`. Service-layer code must not pattern-match
 * exhaustively against this list.
 *
 * `aborted` covers user-requested cancellation (queued or running).
 * `paused` is reserved for the future pause/resume feature — service layer
 *   should treat it as "not running, but not done" today.
 */
export const searchJobStatus = pgEnum("search_job_status", [
  "queued",
  "running",
  "completed",
  "failed",
  "aborted",
  "paused",
]);

export const searchJobs = pgTable(
  "search_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull().default("adspy"),
    keyword: text("keyword").notNull(),
    language: text("language"),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),

    adspyPayload: jsonb("adspy_payload").$type<Record<string, unknown>>().notNull(),

    status: searchJobStatus("status").notNull().default("queued"),
    /** Current AdSpy page being processed (`pages_completed` during run). */
    progressCurrent: integer("progress_current").notNull().default(0),
    /** Configured max pages for this job (`pages_requested`). */
    progressTotal: integer("progress_total").notNull().default(0),
    /** Number of fresh brand rows inserted (`total_brands_persisted`). */
    brandsFoundCount: integer("brands_found_count").notNull().default(0),

    /**
     * User-supplied AdSpy pagination cap. NULL = no cap (run until AdSpy
     * exhausts naturally, the job is aborted, or repeated errors stop us).
     * Validated as a positive integer at submission time.
     */
    pageCap: integer("page_cap"),
    /**
     * Continuation cursor: the next AdSpy page number the handler should
     * fetch. Starts at 1; advances each completed page. If the handler
     * runs out of invocation budget mid-run, it persists this and exits;
     * the next cron tick re-enters the handler and resumes from here.
     */
    nextPageToProcess: integer("next_page_to_process").notNull().default(1),

    /** Total ads observed across all AdSpy pages for this run. */
    totalAdsSeen: integer("total_ads_seen").notNull().default(0),
    /** Distinct candidate Meta page IDs extracted across all AdSpy pages. */
    totalCandidateIdsExtracted: integer("total_candidate_ids_extracted").notNull().default(0),

    // ---- Completeness flags ------------------------------------------------
    // Mutually-coordinated booleans that classify HOW the job ended. The UI
    // turns these into a human-readable completion-status badge in History.
    /** AdSpy returned an empty page or a partial page → results are exhaustive. */
    reachedLastPage: boolean("reached_last_page").notNull().default(false),
    /**
     * Hit the user-supplied `pageCap`; results are NOT exhaustive across
     * AdSpy. (Column name kept for migration stability; semantics now refer
     * exclusively to the per-job pageCap, not any env-wide max.)
     */
    stoppedDueToMaxPages: boolean("stopped_due_to_max_pages").notNull().default(false),
    /** User aborted mid-run. */
    stoppedDueToAbort: boolean("stopped_due_to_abort").notNull().default(false),
    /** Stopped after repeated AdSpy/SC failures. */
    stoppedDueToError: boolean("stopped_due_to_error").notNull().default(false),

    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),

    notes: text("notes"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),

    /** Set by `requestAbort()`. Workers poll this between pipeline steps. */
    abortRequestedAt: timestamp("abort_requested_at", { withTimezone: true }),
    abortRequestedByUserId: text("abort_requested_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),

    pgBossJobId: text("pg_boss_job_id"),

    createdByUserId: text("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("search_jobs_status_idx").on(t.status),
    index("search_jobs_keyword_idx").on(t.keyword),
    index("search_jobs_submitted_idx").on(t.submittedAt),
  ],
);

export type SearchJob = typeof searchJobs.$inferSelect;
export type NewSearchJob = typeof searchJobs.$inferInsert;

/** Append-only event log per search job. UI cannot mutate these. */
export const searchJobEvents = pgTable(
  "search_job_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    searchJobId: uuid("search_job_id")
      .notNull()
      .references(() => searchJobs.id, { onDelete: "cascade" }),
    level: text("level").notNull(),
    code: text("code").notNull(),
    message: text("message"),
    data: jsonb("data").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("search_job_events_job_idx").on(t.searchJobId)],
);

export type SearchJobEvent = typeof searchJobEvents.$inferSelect;
export type NewSearchJobEvent = typeof searchJobEvents.$inferInsert;
