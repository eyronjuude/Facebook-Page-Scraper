import type { SearchJob } from "@/db/schema";

export type CompletionKind =
  | "running"
  | "queued"
  | "deferred"
  | "completed-exhaustive"
  | "completed-page-cap"
  | "aborted"
  | "failed"
  | "paused"
  | "unknown";

export interface CompletionStatus {
  kind: CompletionKind;
  label: string;
  badge: "muted" | "info" | "success" | "destructive" | "warning";
}

/**
 * Map a search-job row to a single readable completion status. Mirrors the
 * mutually-exclusive boolean flags on the row so the UI doesn't need to
 * implement this logic per-component.
 *
 * Precedence is deliberate:
 *   1. Pre-terminal statuses (queued / running / paused) win regardless
 *      of completeness flags — those flags are set as the job exits.
 *   2. A `queued` row with `nextPageToProcess > 1` is a checkpointed
 *      continuation, not a fresh queued job. Render as "Deferred".
 *   3. `stopped_due_to_abort` and `stopped_due_to_error` override
 *      "completed" because the worker can mark a row both completed AND
 *      aborted in narrow races; the abort/error label is the safer story.
 *   4. `stopped_due_to_max_pages` produces "Completed: reached page cap
 *      of N" — explicitly NOT exhaustive even though the row is `completed`.
 *   5. `reached_last_page` is the gold standard: exhaustive across AdSpy.
 */
export function formatCompletionStatus(
  job: Pick<
    SearchJob,
    | "status"
    | "reachedLastPage"
    | "stoppedDueToMaxPages"
    | "stoppedDueToAbort"
    | "stoppedDueToError"
    | "pageCap"
    | "nextPageToProcess"
  >,
): CompletionStatus {
  switch (job.status) {
    case "queued":
      // Continuation cursor > 1 means we've processed at least one page
      // already and are waiting for the next cron tick.
      if (job.nextPageToProcess > 1) {
        return {
          kind: "deferred",
          label: "Deferred: continuing on next queue run",
          badge: "info",
        };
      }
      return { kind: "queued", label: "Queued", badge: "muted" };
    case "running":
      return { kind: "running", label: "Running", badge: "info" };
    case "paused":
      return { kind: "paused", label: "Paused", badge: "muted" };
    case "aborted":
      return { kind: "aborted", label: "Aborted by user", badge: "warning" };
    case "failed":
      return {
        kind: "failed",
        label: "Failed after repeated API errors",
        badge: "destructive",
      };
    case "completed": {
      if (job.stoppedDueToAbort)
        return { kind: "aborted", label: "Aborted by user", badge: "warning" };
      if (job.stoppedDueToError)
        return {
          kind: "failed",
          label: "Failed after repeated API errors",
          badge: "destructive",
        };
      if (job.stoppedDueToMaxPages) {
        const cap = job.pageCap;
        return {
          kind: "completed-page-cap",
          label:
            cap != null ? `Completed: reached page cap of ${cap}` : "Completed: reached page cap",
          badge: "warning",
        };
      }
      if (job.reachedLastPage)
        return {
          kind: "completed-exhaustive",
          label: "Completed: reached end of AdSpy results",
          badge: "success",
        };
      return {
        kind: "completed-exhaustive",
        label: "Completed",
        badge: "success",
      };
    }
    default:
      return { kind: "unknown", label: String(job.status), badge: "muted" };
  }
}

/**
 * Short human-readable label for the page-cap column.
 *   - null → "No page cap"
 *   - N    → "Page cap: N"
 */
export function formatPageCapLabel(cap: number | null): string {
  return cap == null ? "No page cap" : `Page cap: ${cap}`;
}
