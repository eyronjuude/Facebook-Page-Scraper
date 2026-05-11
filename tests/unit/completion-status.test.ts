import { describe, expect, it } from "vitest";
import { formatCompletionStatus } from "@/lib/jobs/completion-status";

/** Build a minimal job row for the status formatter — only the fields it reads. */
function job(overrides: Partial<Parameters<typeof formatCompletionStatus>[0]>) {
  return {
    status: "completed" as const,
    reachedLastPage: false,
    stoppedDueToMaxPages: false,
    stoppedDueToAbort: false,
    stoppedDueToError: false,
    pageCap: null,
    nextPageToProcess: 1,
    ...overrides,
  };
}

describe("formatCompletionStatus", () => {
  it("queued / running / paused short-circuit regardless of flags", () => {
    expect(formatCompletionStatus(job({ status: "queued", reachedLastPage: true })).kind).toBe(
      "queued",
    );
    expect(formatCompletionStatus(job({ status: "running" })).kind).toBe("running");
    expect(formatCompletionStatus(job({ status: "paused" })).kind).toBe("paused");
  });

  it("aborted status maps to 'Aborted by user'", () => {
    const s = formatCompletionStatus(job({ status: "aborted" }));
    expect(s.kind).toBe("aborted");
    expect(s.label).toMatch(/aborted/i);
  });

  it("failed status maps to the repeated-errors label", () => {
    const s = formatCompletionStatus(job({ status: "failed" }));
    expect(s.kind).toBe("failed");
    expect(s.badge).toBe("destructive");
  });

  it("completed + reachedLastPage = exhaustive (success badge)", () => {
    const s = formatCompletionStatus(job({ reachedLastPage: true }));
    expect(s.kind).toBe("completed-exhaustive");
    expect(s.label).toMatch(/reached end/i);
    expect(s.badge).toBe("success");
  });

  it("completed + stoppedDueToMaxPages renders the page-cap completion label", () => {
    // After the page-cap refactor the kind is `completed-page-cap` and the
    // label reads "Completed: reached page cap [of N]" — the old
    // "Completed with limit" wording was retired alongside the env-based cap.
    const s = formatCompletionStatus(job({ stoppedDueToMaxPages: true, pageCap: 20 }));
    expect(s.kind).toBe("completed-page-cap");
    expect(s.label).toBe("Completed: reached page cap of 20");
    expect(s.badge).toBe("warning");
  });

  it("falls back to a cap-less label when the row was marked over-cap but has no pageCap", () => {
    const s = formatCompletionStatus(job({ stoppedDueToMaxPages: true, pageCap: null }));
    expect(s.kind).toBe("completed-page-cap");
    expect(s.label).toBe("Completed: reached page cap");
  });

  it("abort flag on a completed row wins over max-pages (worker-mid-race)", () => {
    const s = formatCompletionStatus(job({ stoppedDueToAbort: true, stoppedDueToMaxPages: true }));
    expect(s.kind).toBe("aborted");
  });

  it("error flag on a completed row wins over max-pages", () => {
    const s = formatCompletionStatus(job({ stoppedDueToError: true, stoppedDueToMaxPages: true }));
    expect(s.kind).toBe("failed");
  });

  it("completed with no flags falls back to plain 'Completed'", () => {
    const s = formatCompletionStatus(job({}));
    expect(s.kind).toBe("completed-exhaustive");
    expect(s.badge).toBe("success");
  });
});
