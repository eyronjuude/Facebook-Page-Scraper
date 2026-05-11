import { describe, expect, it } from "vitest";
import { SearchSubmissionSchema } from "@/lib/validators";

const base = { keyword: "vitamins" };

/**
 * Page cap is OPTIONAL. Empty = no cap. When provided, positive integer
 * only — reject 0, negatives, decimals, non-numeric.
 */
describe("SearchSubmissionSchema.pageCap", () => {
  it("accepts the field entirely omitted (no cap)", () => {
    const r = SearchSubmissionSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.pageCap).toBeUndefined();
  });

  it("accepts empty string (no cap)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.pageCap).toBeUndefined();
  });

  it("accepts a whitespace-only string (no cap)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "   " });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.pageCap).toBeUndefined();
  });

  it("accepts a positive integer", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "15" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.pageCap).toBe(15);
  });

  it("rejects zero", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "0" });
    expect(r.success).toBe(false);
  });

  it("rejects negatives", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "-3" });
    expect(r.success).toBe(false);
  });

  it("rejects decimals", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "2.5" });
    expect(r.success).toBe(false);
  });

  it("rejects non-numeric", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "abc" });
    expect(r.success).toBe(false);
  });

  it("rejects absurdly large values (safety ceiling)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, pageCap: "1000000" });
    expect(r.success).toBe(false);
  });
});
