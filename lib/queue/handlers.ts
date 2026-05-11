import "@/lib/server-only";
import { env, missingLiveCredentials } from "@/lib/config/env";
import { childLogger } from "@/lib/logger";
import {
  ExternalAuthError,
  ExternalRateLimitError,
  ExternalServiceError,
  ExternalValidationError,
  describeError,
} from "@/lib/errors";
import {
  getSearchJob,
  incrementBrandsFound,
  isAbortRequested,
  logSearchEvent,
  markAborted,
  markCompleted,
  markFailed,
  markPipelineStopReason,
  recordPageCompleted,
  recordProgress,
  saveContinuationState,
  tryClaimSequentialJob,
} from "@/lib/services/search-service";
import {
  processCandidatePageId,
  refetchBrand,
  type CandidateOutcome,
} from "@/lib/services/brand-service";
import { createAdSpySource, ADSPY_ADS_PER_PAGE } from "@/lib/sources/adspy/source";
import { createScrapeCreatorsEnricher } from "@/lib/sources/scrapecreators/source";
import type { SourceSearchInput } from "@/lib/sources/types";
import { enqueueAdspySearch } from "./boss";
import type { AdspySearchJobData, BrandRefetchJobData } from "./boss";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";

const log = childLogger({ module: "queue.handlers" });

/**
 * Sentinel thrown when a handler defers execution. Two distinct reasons
 * both end up re-enqueueing the pg-boss job without consuming a retry slot:
 *
 *  - `sequential-gate`: another job is currently running. This job did NOT
 *    execute at all; the search_jobs row stays exactly as it was.
 *  - `continuation`: the job partially executed but ran out of invocation
 *    budget. The handler has already saved `nextPageToProcess` and
 *    transitioned the row back to `queued` BEFORE throwing.
 */
export class DeferredJob extends Error {
  readonly retryAfterMs: number;
  readonly reason: "sequential-gate" | "continuation";
  constructor(
    message: string,
    retryAfterMs: number,
    reason: "sequential-gate" | "continuation" = "sequential-gate",
  ) {
    super(message);
    this.name = "DeferredJob";
    this.retryAfterMs = retryAfterMs;
    this.reason = reason;
  }
}

const DEFERRED_RETRY_MS = 15_000;
/** Wall-clock cushion the handler leaves itself for cleanup before the
 *  cron invocation budget expires. */
const HANDLER_DEADLINE_SAFETY_MS = 4_000;

/**
 * Pipeline:
 *   1. Sequential gate (atomic queued → running, only one at a time).
 *   2. Paginate AdSpy → extract candidate Meta page IDs.
 *   3. For each candidate ID:
 *      - check cancellation flag
 *      - check blacklist
 *      - SC enrichment (source of truth for brand details)
 *      - upsert into `brands` (or fallback-write if SC failed)
 *
 * Cancellation is polled at every page boundary AND between candidates,
 * so abort latency is at most one SC call.
 */
/**
 * Context passed by the processor. `deadline` is the unix-ms instant at
 * which the cron invocation must yield; the handler checkpoints before
 * crossing it. Omit from local-dev `bun run queue:work` callers to run
 * unbounded.
 */
export interface HandlerCtx {
  deadline?: number;
}

export async function handleAdspySearch(
  data: AdspySearchJobData,
  ctx: HandlerCtx = {},
): Promise<void> {
  const job = await getSearchJob(data.searchJobId);

  // Bail fast if the user aborted before the worker picked us up.
  if (job.status === "aborted") {
    log.info({ jobId: job.id }, "job already aborted; skipping");
    return;
  }
  if (await isAbortRequested(job.id)) {
    await markAborted({ id: job.id, notes: buildSummaryNotes({ aborted: true }) });
    await logSearchEvent({
      searchJobId: job.id,
      level: "info",
      code: "search.aborted",
      message: "abort detected before start",
    });
    return;
  }

  // Live-API credential gate. Fail fast and explicitly rather than letting
  // the AdSpy/ScrapeCreators clients throw deep inside the pipeline — the
  // job notes here are surfaced directly to the History page.
  const missing = missingLiveCredentials();
  if (missing.length > 0) {
    const message = `Missing live API credentials: ${missing.join(", ")}. Configure them in the server environment and resubmit.`;
    await markFailed({
      id: job.id,
      errorCode: "external.auth.not_configured",
      errorMessage: message,
      notes: `missing_credentials=${missing.join(",")}`,
    });
    await logSearchEvent({
      searchJobId: job.id,
      level: "error",
      code: "external.auth.not_configured",
      message,
      data: { missing },
    });
    return;
  }

  const claimed = await tryClaimSequentialJob(job.id);
  if (!claimed) {
    log.info({ jobId: job.id }, "deferred: another job is running or this job is no longer queued");
    throw new DeferredJob(`Another adspy search is running`, DEFERRED_RETRY_MS);
  }

  const stored = (job.adspyPayload ?? {}) as Partial<StoredPayload>;
  const input = storedToSourceSearchInput(job.keyword, job.language, stored);
  // `pageCap` is per-job from the user (NULL = unlimited). The env-based
  // MAX_ADSPY_PAGES_PER_SEARCH is gone — user-supplied cap is the only cap.
  const pageCap: number | null = job.pageCap;
  const startPage: number = Math.max(1, job.nextPageToProcess);
  const isResumption = startPage > 1;

  // Surface "Resuming on page N" in History when a continuation kicks in.
  if (isResumption) {
    await logSearchEvent({
      searchJobId: job.id,
      level: "info",
      code: "search.resume",
      message: `resuming from page ${startPage}`,
      data: { fromPage: startPage, pageCap },
    });
  } else {
    await logSearchEvent({
      searchJobId: job.id,
      level: "info",
      code: "search.start",
      message: `keyword="${job.keyword}" lang=${job.language ?? "—"} pageCap=${pageCap ?? "none"}`,
      data: { storedPayload: stored, pageCap },
    });
  }
  // Reset progressTotal display to pageCap whenever set (the user may
  // have re-submitted with a different cap on a resubmitted row in some
  // future flow).
  if (pageCap != null) {
    await recordProgress(job.id, Math.max(0, startPage - 1), pageCap);
  }

  const source = createAdSpySource();
  const enricher = createScrapeCreatorsEnricher();

  // Pipeline counters. Each step bumps its own counter so the post-run
  // `diagnoseZeroBrands` summary can pin "no brands" on the right cause.
  const stats = {
    totalAdsReturned: 0,
    candidatesExtracted: 0,
    duplicatesSkipped: 0,
    blacklistedSkipped: 0,
    sentToScrapeCreators: 0,
    enrichmentSucceeded: 0,
    enrichmentFailed: 0,
    brandsWritten: 0,
    brandsUpdated: 0,
    candidateExceptions: 0,
  };

  let totalFound = 0;
  let totalSkipped = 0;
  let totalEnrichFailed = 0;
  let partial = false;
  // Tracks pages processed IN THIS INVOCATION (not cumulative across
  // resumptions). For cumulative display, see `progressCurrent` on the
  // row, which is bumped by `recordPageCompleted` and persists across
  // deferrals.
  let pagesCompleted = 0;
  /** Mutually-exclusive completion classifier. Default = exhaustive. */
  type StopReason = "last_page" | "max_pages" | "abort" | "error";
  let stopReason: StopReason = "last_page";
  /** Tracks IDs already processed in this run to count duplicates explicitly. */
  const seenPageIds = new Set<string>();

  try {
    // Loop bounds:
    //   - lower: startPage (resume point; 1 for fresh runs)
    //   - upper: pageCap when set, otherwise Number.POSITIVE_INFINITY
    //     ("paginate until AdSpy exhausts"). Stop conditions inside the
    //     loop handle every real-world termination.
    const upperBound = pageCap ?? Number.POSITIVE_INFINITY;
    pageLoop: for (let page = startPage; page <= upperBound; page++) {
      // Continuation checkpoint: if we're within the safety cushion of the
      // invocation deadline, persist `nextPageToProcess` and defer the
      // remainder of the job to the next cron tick. The job is NOT marked
      // completed; UI shows it as "Deferred: continuing on next queue run".
      if (ctx.deadline != null && Date.now() > ctx.deadline - HANDLER_DEADLINE_SAFETY_MS) {
        log.info(
          { jobId: job.id, nextPage: page, pagesCompletedThisRun: pagesCompleted },
          "invocation budget reached; deferring continuation",
        );
        await saveContinuationState({ id: job.id, nextPage: page });
        await logSearchEvent({
          searchJobId: job.id,
          level: "info",
          code: "search.deferred",
          message: `invocation budget reached after page ${page - 1}; continuing on next queue run`,
          data: { nextPage: page, pagesCompletedThisRun: pagesCompleted },
        });
        throw new DeferredJob(
          `continuation: will resume at page ${page}`,
          DEFERRED_RETRY_MS,
          "continuation",
        );
      }
      if (await isAbortRequested(job.id)) {
        stopReason = "abort";
        break;
      }

      let res: Awaited<ReturnType<typeof source.search>>;
      try {
        res = await source.search(input, page);
      } catch (err) {
        log.error({ err, jobId: job.id, page }, "adspy source.search threw");
        throw err;
      }

      stats.totalAdsReturned += res.rawAdsCount;
      stats.candidatesExtracted += res.brands.length;
      pagesCompleted = page;

      log.info(
        {
          jobId: job.id,
          page,
          ads: res.rawAdsCount,
          candidates: res.brands.length,
        },
        "adspy page fetched",
      );
      await logSearchEvent({
        searchJobId: job.id,
        level: "info",
        code: "search.page",
        message: `page ${page} → ${res.brands.length} candidate(s) from ${res.rawAdsCount} ad(s)`,
        data: { page, candidates: res.brands.length, ads: res.rawAdsCount },
      });
      // Persist per-page counters atomically so the live queue UI reflects
      // progress in real time. Total fields are incremented in SQL to avoid
      // racing the post-completion `markCompleted` UPDATE.
      await recordPageCompleted({
        id: job.id,
        page,
        adsOnPage: res.rawAdsCount,
        candidatesOnPage: res.brands.length,
      });

      // Process every candidate on this page BEFORE deciding whether to
      // continue paginating — we want partial-page brands captured even
      // when this is the last page.
      for (const candidate of res.brands) {
        if (await isAbortRequested(job.id)) {
          stopReason = "abort";
          break pageLoop;
        }

        // Run-local duplicate guard so we can attribute "no brands" to
        // duplicates if a search keeps returning the same IDs across pages.
        if (seenPageIds.has(candidate.metaPageId)) {
          stats.duplicatesSkipped++;
          continue;
        }
        seenPageIds.add(candidate.metaPageId);

        stats.sentToScrapeCreators++;
        let outcome: CandidateOutcome;
        try {
          outcome = await processCandidatePageId({
            candidate,
            searchJobId: job.id,
            folderId: job.folderId,
            userId: job.createdByUserId,
            enricher,
          });
        } catch (err) {
          if (err instanceof ExternalRateLimitError) throw err; // fail the job
          partial = true;
          stats.candidateExceptions++;
          const { code, message } = describeError(err);
          log.error(
            { err, jobId: job.id, metaPageId: candidate.metaPageId, code },
            "candidate processing threw",
          );
          await logSearchEvent({
            searchJobId: job.id,
            level: "warn",
            code: "candidate.failed",
            message: `pageId=${candidate.metaPageId} ${code}: ${message}`,
          });
          continue;
        }

        switch (outcome.kind) {
          case "blacklisted":
            totalSkipped++;
            stats.blacklistedSkipped++;
            await logSearchEvent({
              searchJobId: job.id,
              level: "info",
              code: "blacklist.skipped",
              message: `pageId=${outcome.metaPageId}`,
              data: { metaPageId: outcome.metaPageId },
            });
            break;
          case "enrichment-failed":
            partial = true;
            totalEnrichFailed++;
            stats.enrichmentFailed++;
            await logSearchEvent({
              searchJobId: job.id,
              level: "warn",
              code: "enrich.failed",
              message: `pageId=${outcome.metaPageId} ${outcome.errorCode}: ${outcome.message}`,
              data: { metaPageId: outcome.metaPageId, errorCode: outcome.errorCode },
            });
            break;
          case "written":
            stats.enrichmentSucceeded++;
            if (outcome.inserted) {
              totalFound++;
              stats.brandsWritten++;
              await incrementBrandsFound(job.id, 1);
            } else {
              stats.brandsUpdated++;
            }
            break;
        }
      }

      pagesCompleted++;

      // Explicit stop reasons (priority: abort handled above):
      //   * AdSpy returned 0 ads → end of results
      //   * AdSpy returned fewer than the documented page size → last page
      // Empty/short-page = exhaustive (`reachedLastPage`), not a failure.
      if (res.rawAdsCount === 0 || res.rawAdsCount < ADSPY_ADS_PER_PAGE) {
        stopReason = "last_page";
        break pageLoop;
      }

      // Reached the user-supplied page cap → NOT exhaustive. Surface in
      // History as "Completed: reached page cap of N".
      if (pageCap != null && page >= pageCap) {
        stopReason = "max_pages";
        break pageLoop;
      }
    }

    // Summary log + diagnostic event. Always emit the stats so the History
    // page can show what each step did regardless of outcome.
    log.info({ jobId: job.id, stats, totalFound, pagesCompleted, stopReason }, "pipeline summary");
    await logSearchEvent({
      searchJobId: job.id,
      level: "info",
      code: "pipeline.stats",
      message: "pipeline counters",
      data: { ...stats, totalFound, pagesCompleted, stopReason },
    });

    if (totalFound === 0 && stopReason !== "abort") {
      const diagnosis = diagnoseZeroBrands(stats);
      await logSearchEvent({
        searchJobId: job.id,
        level: "warn",
        code: "zero_brands",
        message: diagnosis.message,
        data: diagnosis,
      });
    }

    // Persist the completion-classification booleans BEFORE we flip the
    // status to completed/aborted — so a UI poll that lands between the
    // two writes still sees consistent state.
    await markPipelineStopReason(job.id, {
      reachedLastPage: stopReason === "last_page",
      stoppedDueToMaxPages: stopReason === "max_pages",
      stoppedDueToAbort: stopReason === "abort",
      stoppedDueToError: stopReason === "error",
    });

    if (stopReason === "abort") {
      await markAborted({
        id: job.id,
        notes: buildSummaryNotes({
          totalFound,
          totalSkipped,
          totalEnrichFailed,
          aborted: true,
          pagesCompleted,
          stopReason,
        }),
      });
      await logSearchEvent({
        searchJobId: job.id,
        level: "info",
        code: "search.aborted",
        message: `aborted mid-pipeline · ${totalFound} brand(s) saved · ${pagesCompleted} page(s) processed`,
      });
    } else {
      await markCompleted({
        id: job.id,
        notes: buildSummaryNotes({
          totalFound,
          totalSkipped,
          totalEnrichFailed,
          partial,
          pagesCompleted,
          stopReason,
        }),
      });
      await logSearchEvent({
        searchJobId: job.id,
        level: "info",
        code: "search.complete",
        message: `${totalFound} new brand(s), ${totalSkipped} skipped, ${totalEnrichFailed} enrichment failure(s); stop=${stopReason} after ${pagesCompleted} page(s)`,
      });
    }

    // Chain the next queued job immediately rather than waiting for cron.
    try {
      await enqueueAdspySearchKickoff();
    } catch (err) {
      log.warn({ err }, "post-completion kickoff failed (will rely on cron)");
    }
  } catch (err) {
    if (err instanceof DeferredJob) throw err;
    const code = errorCode(err);
    const { message } = describeError(err);
    log.error({ err, jobId: job.id }, "adspy search failed");
    await markPipelineStopReason(job.id, { stoppedDueToError: true });
    await markFailed({
      id: job.id,
      errorCode: code,
      errorMessage: message,
      notes: buildSummaryNotes({
        totalFound,
        totalSkipped,
        totalEnrichFailed,
        partial: true,
        pagesCompleted,
        stopReason: "error",
      }),
    });
    await logSearchEvent({
      searchJobId: job.id,
      level: "error",
      code,
      message,
    });
    throw err;
  }
}

export async function handleBrandRefetch(data: BrandRefetchJobData): Promise<void> {
  await refetchBrand({ brandId: data.brandId, userId: data.triggeredByUserId });
}

/**
 * Look for any `queued` job and re-enqueue it. Used after a successful
 * completion/abort to chain the next pending search without cron latency.
 */
async function enqueueAdspySearchKickoff() {
  const { searchJobs } = await import("@/db/schema");
  const rows = await db
    .select({ id: searchJobs.id })
    .from(searchJobs)
    .where(eq(searchJobs.status, "queued"))
    .orderBy(searchJobs.submittedAt)
    .limit(1);
  const next = rows[0];
  if (!next) return;
  await enqueueAdspySearch({ searchJobId: next.id });
}

function errorCode(err: unknown): string {
  if (err instanceof ExternalAuthError) return "external.auth";
  if (err instanceof ExternalRateLimitError) return "external.rate_limit";
  if (err instanceof ExternalValidationError) return "external.validation";
  if (err instanceof ExternalServiceError) return "external.service";
  return "unknown";
}

/**
 * Pipeline counters surfaced as the `pipeline.stats` event. Exported so
 * tests and the History UI can render them.
 */
export interface PipelineStats {
  totalAdsReturned: number;
  candidatesExtracted: number;
  duplicatesSkipped: number;
  blacklistedSkipped: number;
  sentToScrapeCreators: number;
  enrichmentSucceeded: number;
  enrichmentFailed: number;
  brandsWritten: number;
  brandsUpdated: number;
  candidateExceptions: number;
}

/**
 * Categorize WHY a job ended with zero brands. Returns the most specific
 * reason given the counter state, so the History page (or a developer)
 * can pinpoint the failed step without grep-ing logs.
 */
export function diagnoseZeroBrands(stats: PipelineStats): {
  reason: string;
  message: string;
} {
  if (stats.totalAdsReturned === 0) {
    return {
      reason: "adspy_zero_ads",
      message: "AdSpy returned 0 ads for this query — try different filters or keyword.",
    };
  }
  if (stats.candidatesExtracted === 0) {
    return {
      reason: "no_page_ids_extracted",
      message:
        "AdSpy returned ads but no page/user IDs could be extracted. Check actor.userId vs page_id shape in the response.",
    };
  }
  const distinctCandidates = stats.candidatesExtracted - stats.duplicatesSkipped;
  if (distinctCandidates <= 0) {
    return {
      reason: "all_duplicates",
      message: "Every candidate ID was a duplicate of one already processed in this run.",
    };
  }
  // All distinct candidates ended up on the blacklist. Requires
  // blacklistedSkipped > 0 — the previous form `0 === 0 + 0` falsely fired
  // whenever nothing reached SC for any other reason (e.g. when every
  // candidate threw an exception before the blacklist check).
  if (stats.blacklistedSkipped > 0 && stats.blacklistedSkipped >= distinctCandidates) {
    return {
      reason: "all_blacklisted",
      message: `All ${stats.blacklistedSkipped} candidate(s) were on the blacklist.`,
    };
  }
  // Exceptions take priority over SC enrichment failures: a thrown error
  // surfaces a real bug, whereas SC failures are typically upstream issues.
  if (stats.candidateExceptions > 0 && stats.brandsWritten === 0) {
    return {
      reason: "candidate_exceptions",
      message: `${stats.candidateExceptions} candidate(s) threw unexpected errors during processing. Check structured logs for stack traces.`,
    };
  }
  if (stats.enrichmentFailed > 0 && stats.enrichmentSucceeded === 0) {
    return {
      reason: "all_enrichment_failed",
      message: `ScrapeCreators enrichment failed for all ${stats.enrichmentFailed} candidate(s). Check API key / quota / endpoint.`,
    };
  }
  if (stats.enrichmentSucceeded > 0 && stats.brandsWritten === 0) {
    return {
      reason: "upsert_succeeded_as_updates",
      message: `Enrichment succeeded for ${stats.enrichmentSucceeded} candidate(s) but they all already existed (updated rather than inserted).`,
    };
  }
  return {
    reason: "unknown",
    message: "Zero brands written but no specific cause detected. Inspect the structured logs.",
  };
}

function buildSummaryNotes(opts: {
  totalFound?: number;
  totalSkipped?: number;
  totalEnrichFailed?: number;
  partial?: boolean;
  aborted?: boolean;
  pagesCompleted?: number;
  stopReason?: "last_page" | "max_pages" | "abort" | "error";
}): string {
  const bits: string[] = [];
  if (typeof opts.totalFound === "number") bits.push(`found=${opts.totalFound}`);
  if (opts.totalSkipped) bits.push(`skipped_blacklisted=${opts.totalSkipped}`);
  if (opts.totalEnrichFailed) bits.push(`enrich_failed=${opts.totalEnrichFailed}`);
  if (typeof opts.pagesCompleted === "number") bits.push(`pages=${opts.pagesCompleted}`);
  if (opts.stopReason) bits.push(`stop=${opts.stopReason}`);
  if (opts.partial) bits.push("partial_completion");
  if (opts.aborted) bits.push("aborted");
  return bits.join(" ");
}

/** Stored payload shape (kept in sync with server/actions/search-actions.ts). */
interface StoredPayload {
  siteType?: "facebook" | "instagram";
  searchType?: SourceSearchInput["searchType"];
  language?: string | null;
  countries?: string[];
  mediaType?: "video" | "photo";
  ages?: [number] | [number, number];
  orderBy?: string;
  details?: boolean;
  seenBetween?: [string, string];
  createdBetween?: [string, string];
}

function storedToSourceSearchInput(
  keyword: string,
  language: string | null,
  s: Partial<StoredPayload>,
): SourceSearchInput {
  return {
    keyword,
    language: s.language ?? language ?? undefined,
    siteType: s.siteType ?? "facebook",
    searchType: s.searchType ?? "texts",
    countries: s.countries?.length ? s.countries : undefined,
    mediaType: s.mediaType,
    ageRange: s.ages,
    orderBy: s.orderBy,
    details: s.details ?? true,
    seenBetween: s.seenBetween,
    createdBetween: s.createdBetween,
  };
}
