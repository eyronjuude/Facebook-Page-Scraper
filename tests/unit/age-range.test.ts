import { describe, expect, it } from "vitest";
import { SearchSubmissionSchema } from "@/lib/validators";

/**
 * Age range is fully optional. Tests cover every combination explicitly
 * because the previous `z.coerce.number().optional()` shape silently
 * rejected empty strings — exactly the bug we're fixing here.
 */
describe("SearchSubmissionSchema.ages", () => {
  const base = { keyword: "vitamins" };

  it("accepts both fields blank (empty string) — no validation error", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "", ageMax: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ageMin).toBeUndefined();
      expect(r.data.ageMax).toBeUndefined();
    }
  });

  it("accepts both fields entirely omitted", () => {
    const r = SearchSubmissionSchema.safeParse(base);
    expect(r.success).toBe(true);
  });

  it("accepts min only, blank max", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "25", ageMax: "" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ageMin).toBe(25);
      expect(r.data.ageMax).toBeUndefined();
    }
  });

  it("rejects max-only (no AdSpy mapping)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "", ageMax: "55" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const msg = r.error.issues.find((i) => i.path[0] === "ageMin")?.message ?? "";
      expect(msg.toLowerCase()).toContain("minimum");
    }
  });

  it("accepts both set and valid", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "20", ageMax: "40" });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ageMin).toBe(20);
      expect(r.data.ageMax).toBe(40);
    }
  });

  it("rejects min > max", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "50", ageMax: "30" });
    expect(r.success).toBe(false);
  });

  it("rejects out-of-range min (< 18)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "12" });
    expect(r.success).toBe(false);
  });

  it("rejects out-of-range max (> 64)", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "30", ageMax: "70" });
    expect(r.success).toBe(false);
  });

  it("rejects non-numeric input", () => {
    const r = SearchSubmissionSchema.safeParse({ ...base, ageMin: "abc" });
    expect(r.success).toBe(false);
  });
});
