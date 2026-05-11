import "@/lib/server-only";
import { and, desc, eq, ne, notExists, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { searchJobs, searchJobEvents, type SearchJob } from "@/db/schema";
import { NotFoundError } from "@/lib/errors";
import { writeAudit } from "./audit-service";

export interface CreateSearchJobInput {
  source: string;
  keyword: string;
  language?: string | null;
  folderId?: string | null;
  adspyPayload: Record<string, unknown>;
  /** User-supplied AdSpy page cap. Null = no cap. */
  pageCap?: number | null;
  notes?: string | null;
  userId: string;
}

export async function createSearchJob(input: CreateSearchJobInput): Promise<SearchJob> {
  const [row] = await db
    .insert(searchJobs)
    .values({
      source: input.source,
      keyword: input.keyword,
      language: input.language ?? null,
      folderId: input.folderId ?? null,
      adspyPayload: input.adspyPayload,
      pageCap: input.pageCap ?? null,
      // `progressTotal` doubles as a display hint — set to pageCap when
      // known, otherwise 0 (UI renders "—" for the denominator).
      progressTotal: input.pageCap ?? 0,
      notes: input.notes ?? null,
      createdByUserId: input.userId,
    })
    .returning();
  if (!row) throw new Error("Failed to insert search job");
  await writeAudit({
    actorUserId: input.userId,
    action: "search.submit",
    targetType: "search_job",
    targetId: row.id,
    data: { keyword: input.keyword, pageCap: input.pageCap ?? null },
  });
  return row;
}

export async function listSearchJobs(opts: { limit?: number } = {}): Promise<SearchJob[]> {
  return db
    .select()
    .from(searchJobs)
    .orderBy(desc(searchJobs.submittedAt))
    .limit(Math.min(opts.limit ?? 100, 500));
}

export async function getSearchJob(id: string): Promise<SearchJob> {
  const [row] = await db.select().from(searchJobs).where(eq(searchJobs.id, id)).limit(1);
  if (!row) throw new NotFoundError("SearchJob");
  return row;
}

export async function markRunning(id: string) {
  await db
    .update(searchJobs)
    .set({ status: "running", startedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(searchJobs.id, id), eq(searchJobs.status, "queued")));
}

/**
 * Atomic "claim" for sequential execution. Transitions `queued → running`
 * for the given job ONLY if no other job is currently `running`. Returns
 * true if the claim succeeded.
 *
 * Uses the typed builder (not raw SQL) so the result shape stays stable
 * across drizzle-orm minor versions. The `notExists` subquery + the
 * `id != $1` clause sit inside the UPDATE's WHERE so check + transition
 * are atomic; Postgres row-level locking serializes concurrent workers.
 */
export async function tryClaimSequentialJob(id: string): Promise<boolean> {
  const otherRunning = db
    .select({ x: sql<number>`1` })
    .from(searchJobs)
    .where(and(eq(searchJobs.status, "running"), ne(searchJobs.id, id)));

  const rows = await db
    .update(searchJobs)
    .set({ status: "running", startedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(searchJobs.id, id), eq(searchJobs.status, "queued"), notExists(otherRunning)))
    .returning({ id: searchJobs.id });
  return rows.length > 0;
}

export async function recordProgress(id: string, current: number, total: number) {
  await db
    .update(searchJobs)
    .set({ progressCurrent: current, progressTotal: total, updatedAt: sql`now()` })
    .where(eq(searchJobs.id, id));
}

export async function incrementBrandsFound(id: string, delta: number) {
  if (delta <= 0) return;
  await db
    .update(searchJobs)
    .set({
      brandsFoundCount: sql`${searchJobs.brandsFoundCount} + ${delta}`,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, id));
}

/**
 * Per-page counter bump. Combined into a single UPDATE so the UI's live
 * progress display sees consistent snapshots — the queue auto-refresh
 * polls every few seconds and would otherwise catch partial state.
 */
export async function recordPageCompleted(opts: {
  id: string;
  page: number;
  adsOnPage: number;
  candidatesOnPage: number;
}) {
  await db
    .update(searchJobs)
    .set({
      progressCurrent: opts.page,
      totalAdsSeen: sql`${searchJobs.totalAdsSeen} + ${opts.adsOnPage}`,
      totalCandidateIdsExtracted: sql`${searchJobs.totalCandidateIdsExtracted} + ${opts.candidatesOnPage}`,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, opts.id));
}

/**
 * Persist continuation state and demote the job back to `queued` so the
 * next cron pickup resumes from `nextPage`. The sequential gate's
 * `notExists(running)` predicate sees this row as eligible again — same
 * pg-boss job re-enqueue handled by the processor.
 *
 * Used when the handler's invocation budget is about to expire mid-run.
 * The job is NOT marked completed; total counters and stop flags stay
 * untouched so the next invocation picks up cleanly.
 */
export async function saveContinuationState(opts: { id: string; nextPage: number }): Promise<void> {
  await db
    .update(searchJobs)
    .set({
      status: "queued",
      nextPageToProcess: opts.nextPage,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, opts.id));
}

/**
 * Set the mutually-exclusive completion-classification flags on the row
 * when the pipeline exits. The handler picks the right boolean and this
 * helper persists it.
 */
export async function markPipelineStopReason(
  id: string,
  flags: {
    reachedLastPage?: boolean;
    stoppedDueToMaxPages?: boolean;
    stoppedDueToAbort?: boolean;
    stoppedDueToError?: boolean;
  },
) {
  await db
    .update(searchJobs)
    .set({
      reachedLastPage: flags.reachedLastPage ?? false,
      stoppedDueToMaxPages: flags.stoppedDueToMaxPages ?? false,
      stoppedDueToAbort: flags.stoppedDueToAbort ?? false,
      stoppedDueToError: flags.stoppedDueToError ?? false,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, id));
}

export async function markCompleted(opts: { id: string; notes?: string | null }) {
  const startedAtRow = await db
    .select({ startedAt: searchJobs.startedAt })
    .from(searchJobs)
    .where(eq(searchJobs.id, opts.id))
    .limit(1);
  const startedAt = startedAtRow[0]?.startedAt;
  const duration = startedAt ? Date.now() - new Date(startedAt).getTime() : null;
  await db
    .update(searchJobs)
    .set({
      status: "completed",
      completedAt: sql`now()`,
      durationMs: duration,
      notes: opts.notes ?? sql`${searchJobs.notes}`,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, opts.id));
}

export async function markFailed(opts: {
  id: string;
  errorCode: string;
  errorMessage: string;
  notes?: string | null;
}) {
  await db
    .update(searchJobs)
    .set({
      status: "failed",
      errorCode: opts.errorCode,
      errorMessage: opts.errorMessage,
      notes: opts.notes ?? sql`${searchJobs.notes}`,
      completedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, opts.id));
}

/**
 * Mark a job as aborted. Used both for the "queued → aborted" path (user
 * stopped a job before it ran) and the "running → aborted" path (worker
 * observed the cancellation flag mid-pipeline).
 *
 * The state model intentionally allows transitioning from any pre-terminal
 * state. Future `paused` will plug in here too.
 */
export async function markAborted(opts: { id: string; notes?: string | null }) {
  const startedAtRow = await db
    .select({ startedAt: searchJobs.startedAt })
    .from(searchJobs)
    .where(eq(searchJobs.id, opts.id))
    .limit(1);
  const startedAt = startedAtRow[0]?.startedAt;
  const duration = startedAt ? Date.now() - new Date(startedAt).getTime() : null;
  await db
    .update(searchJobs)
    .set({
      status: "aborted",
      completedAt: sql`now()`,
      durationMs: duration,
      notes: opts.notes ?? sql`${searchJobs.notes}`,
      updatedAt: sql`now()`,
    })
    .where(eq(searchJobs.id, opts.id));
}

/**
 * Stamp the cancellation flag. Workers poll `isAbortRequested(id)` between
 * pipeline steps. If the job is still `queued`, transition straight to
 * `aborted` so it never gets picked up.
 */
export async function requestAbort(opts: { id: string; userId: string }) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ status: searchJobs.status })
      .from(searchJobs)
      .where(eq(searchJobs.id, opts.id))
      .limit(1);
    if (!row) throw new NotFoundError("SearchJob");

    // Pre-terminal states only. Refusing on terminal states keeps the audit
    // trail honest and avoids "aborting" a completed run.
    const isTerminal =
      row.status === "completed" || row.status === "failed" || row.status === "aborted";
    if (isTerminal) return { ok: false as const, status: row.status };

    await tx
      .update(searchJobs)
      .set({
        abortRequestedAt: sql`now()`,
        abortRequestedByUserId: opts.userId,
        updatedAt: sql`now()`,
      })
      .where(eq(searchJobs.id, opts.id));

    if (row.status === "queued") {
      await tx
        .update(searchJobs)
        .set({
          status: "aborted",
          completedAt: sql`now()`,
          notes: sql`coalesce(${searchJobs.notes}, '') || 'aborted_before_start'`,
          updatedAt: sql`now()`,
        })
        .where(eq(searchJobs.id, opts.id));
    }
    return { ok: true as const, prevStatus: row.status };
  });
}

/** Poll-friendly helper. Workers call this between pipeline steps. */
export async function isAbortRequested(id: string): Promise<boolean> {
  const [row] = await db
    .select({ abortRequestedAt: searchJobs.abortRequestedAt })
    .from(searchJobs)
    .where(eq(searchJobs.id, id))
    .limit(1);
  return !!row?.abortRequestedAt;
}

export async function logSearchEvent(opts: {
  searchJobId: string;
  level: "info" | "warn" | "error";
  code: string;
  message?: string;
  data?: Record<string, unknown> | null;
}) {
  await db.insert(searchJobEvents).values({
    searchJobId: opts.searchJobId,
    level: opts.level,
    code: opts.code,
    message: opts.message ?? null,
    data: opts.data ?? null,
  });
}

export async function getSearchJobEvents(searchJobId: string) {
  return db
    .select()
    .from(searchJobEvents)
    .where(eq(searchJobEvents.searchJobId, searchJobId))
    .orderBy(desc(searchJobEvents.createdAt))
    .limit(500);
}
