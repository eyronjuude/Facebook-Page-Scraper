import "@/lib/server-only";
import { env } from "@/lib/config/env";
import { childLogger } from "@/lib/logger";
import { getBoss, JOB_NAMES, type AdspySearchJobData, type BrandRefetchJobData } from "./boss";
import { handleAdspySearch, handleBrandRefetch, DeferredJob } from "./handlers";

const log = childLogger({ module: "queue.processor" });

export interface ProcessResult {
  processed: number;
  failed: number;
  deferred: number;
  durationMs: number;
  remaining: number;
}

/**
 * Bounded pull-based processor. Designed for Vercel serverless: pulls up to
 * QUEUE_PROCESS_MAX_JOBS or runs for QUEUE_PROCESS_MAX_MS, whichever comes
 * first, then exits cleanly. NEVER starts a long-lived worker.
 *
 * Sequential gate: `handleAdspySearch` throws `DeferredJob` when another
 * AdSpy search is already running. The processor catches that and
 * re-enqueues with `startAfter` so the deferred job retries on a later
 * tick instead of consuming a pg-boss retry slot. Brand refetches don't
 * participate in the gate; they're cheap and read-mostly.
 */
export async function processQueueBounded(): Promise<ProcessResult> {
  const start = Date.now();
  const deadline = start + env.QUEUE_PROCESS_MAX_MS;
  const maxJobs = env.QUEUE_PROCESS_MAX_JOBS;

  const boss = await getBoss();
  let processed = 0;
  let failed = 0;
  let deferred = 0;

  while (processed + failed + deferred < maxJobs && Date.now() < deadline) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 1500) break;

    const batchSize = Math.min(5, maxJobs - processed - failed - deferred);
    // pg-boss v10: fetch(name, { batchSize, includeMetadata?, priority? }).
    // Earlier majors took batchSize as a positional arg.
    const batch = (
      await Promise.all([
        boss.fetch(JOB_NAMES.AdspySearch, { batchSize }),
        boss.fetch(JOB_NAMES.BrandRefetch, { batchSize }),
      ])
    ).flat();

    if (batch.length === 0) break;

    for (const job of batch) {
      if (!job) continue;
      try {
        switch (job.name) {
          case JOB_NAMES.AdspySearch:
            // Pass the bounded-invocation deadline so the handler can
            // checkpoint mid-pagination on a long search and resume next tick.
            await handleAdspySearch(job.data as AdspySearchJobData, { deadline });
            break;
          case JOB_NAMES.BrandRefetch:
            await handleBrandRefetch(job.data as BrandRefetchJobData);
            break;
          default:
            log.warn({ name: job.name }, "unknown job type");
        }
        await boss.complete(job.name, job.id);
        processed++;
      } catch (err) {
        if (err instanceof DeferredJob) {
          // Two deferral reasons land here:
          //   * `sequential-gate` — another job is running; this one didn't
          //     execute at all. The row is untouched.
          //   * `continuation` — long search ran out of invocation budget;
          //     the handler already saved `nextPageToProcess` and demoted
          //     the row back to `queued` before throwing.
          // Either way: complete the current pg-boss record (so the retry
          // counter doesn't burn down on a benign deferral) and re-enqueue
          // a fresh pg-boss job for the next tick.
          await boss.complete(job.name, job.id);
          try {
            await boss.send(job.name, job.data, {
              startAfter: Math.ceil(err.retryAfterMs / 1000),
              singletonKey: (job.data as AdspySearchJobData).searchJobId,
            });
          } catch (sendErr) {
            log.warn({ sendErr, jobId: job.id, reason: err.reason }, "deferred re-enqueue failed");
          }
          deferred++;
          continue;
        }
        failed++;
        log.error({ err, id: job.id, name: job.name }, "job failed");
        try {
          await boss.fail(job.name, job.id, {
            message: err instanceof Error ? err.message : "unknown",
          });
        } catch (failErr) {
          log.error({ failErr }, "boss.fail errored");
        }
      }
    }
  }

  const remaining = await boss
    .getQueueSize(JOB_NAMES.AdspySearch)
    .catch(() => 0)
    .then(async (n) => n + (await boss.getQueueSize(JOB_NAMES.BrandRefetch).catch(() => 0)));

  return { processed, failed, deferred, durationMs: Date.now() - start, remaining };
}
