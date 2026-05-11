import { describe, expect, it } from "vitest";
import { formatCompletionStatus, formatPageCapLabel } from "@/lib/jobs/completion-status";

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

describe("formatPageCapLabel", () => {
  it("renders 'No page cap' when null", () => {
    expect(formatPageCapLabel(null)).toBe("No page cap");
  });
  it("renders 'Page cap: N' when set", () => {
    expect(formatPageCapLabel(20)).toBe("Page cap: 20");
  });
});

describe("formatCompletionStatus — page cap & deferral", () => {
  it("queued + nextPageToProcess > 1 renders as Deferred", () => {
    const s = formatCompletionStatus(job({ status: "queued", nextPageToProcess: 7 }));
    expect(s.kind).toBe("deferred");
    expect(s.label).toMatch(/deferred/i);
    expect(s.label).toMatch(/next queue run/i);
    expect(s.badge).toBe("info");
  });

  it("queued + nextPageToProcess === 1 is plain Queued (fresh job)", () => {
    const s = formatCompletionStatus(job({ status: "queued", nextPageToProcess: 1 }));
    expect(s.kind).toBe("queued");
  });

  it("completed + stoppedDueToMaxPages + pageCap = 'reached page cap of N'", () => {
    const s = formatCompletionStatus(job({ stoppedDueToMaxPages: true, pageCap: 50 }));
    expect(s.kind).toBe("completed-page-cap");
    expect(s.label).toBe("Completed: reached page cap of 50");
    expect(s.badge).toBe("warning");
  });

  it("completed + stoppedDueToMaxPages + null pageCap (legacy row) still renders sensibly", () => {
    const s = formatCompletionStatus(job({ stoppedDueToMaxPages: true, pageCap: null }));
    expect(s.kind).toBe("completed-page-cap");
    expect(s.label).toBe("Completed: reached page cap");
  });

  it("completed + reachedLastPage = exhaustive (success), pageCap irrelevant", () => {
    const s = formatCompletionStatus(job({ reachedLastPage: true, pageCap: 100 }));
    expect(s.kind).toBe("completed-exhaustive");
    expect(s.label).toMatch(/reached end/i);
    expect(s.badge).toBe("success");
  });

  it("abort overrides max-pages even when both are set (worker race)", () => {
    const s = formatCompletionStatus(
      job({ stoppedDueToAbort: true, stoppedDueToMaxPages: true, pageCap: 10 }),
    );
    expect(s.kind).toBe("aborted");
  });
});
