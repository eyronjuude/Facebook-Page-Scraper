import { describe, expect, it } from "vitest";
import { buildAdSpyPayload, ADSPY_ADS_PER_PAGE } from "@/lib/sources/adspy/source";
import { AdSpySearchPayload, formatAdSpyDate } from "@/lib/sources/adspy/types";

describe("buildAdSpyPayload", () => {
  it('emits details as the literal string "true" (AdSpy rejects boolean true)', () => {
    const out = buildAdSpyPayload({ keyword: "vitamins" }, 1);
    expect(out.details).toBe("true");
  });

  it("passes language as a plural `languages` array, not singular `lang`", () => {
    const out = buildAdSpyPayload({ keyword: "x", language: "eng" }, 2);
    expect(out.languages).toEqual(["eng"]);
    expect((out as Record<string, unknown>).lang).toBeUndefined();
  });

  it("omits seenBetween entirely when the caller didn't supply one", () => {
    const out = buildAdSpyPayload({ keyword: "x" }, 1);
    expect(out.seenBetween).toBeUndefined();
  });

  it("only includes orderBy when explicitly set", () => {
    expect(buildAdSpyPayload({ keyword: "x" }, 1).orderBy).toBeUndefined();
    expect(buildAdSpyPayload({ keyword: "x", orderBy: "total_likes" }, 1).orderBy).toBe(
      "total_likes",
    );
  });

  it("omits every optional filter when not supplied (broad search → broad request)", () => {
    const out = buildAdSpyPayload({ keyword: "x" }, 1);
    expect(out.countries).toBeUndefined();
    expect(out.buttons).toBeUndefined();
    expect(out.mediaType).toBeUndefined();
    expect(out.ages).toBeUndefined();
    expect(out.gender).toBeUndefined();
    expect(out.seenBetween).toBeUndefined();
    expect(out.createdBetween).toBeUndefined();
    expect(out.languages).toBeUndefined();
  });

  it("drops empty arrays so AdSpy doesn't reject empty filters", () => {
    const out = buildAdSpyPayload({ keyword: "x", countries: [], buttons: [] }, 1);
    expect(out.countries).toBeUndefined();
    expect(out.buttons).toBeUndefined();
  });

  it("formats supplied date ranges to AdSpy's `d-MMM-yyyy` wire format", () => {
    const out = buildAdSpyPayload(
      {
        keyword: "x",
        seenBetween: ["2025-04-08", "2025-04-15"],
        createdBetween: ["2024-12-01", "2024-12-31"],
      },
      1,
    );
    expect(out.seenBetween).toEqual(["8-Apr-2025", "15-Apr-2025"]);
    expect(out.createdBetween).toEqual(["1-Dec-2024", "31-Dec-2024"]);
  });

  it("produces a payload that passes the AdSpySearchPayload zod schema", () => {
    const out = buildAdSpyPayload(
      { keyword: "vitamins", language: "eng", countries: ["US", "GB"], searchType: "texts" },
      3,
    );
    const result = AdSpySearchPayload.safeParse(out);
    expect(result.success).toBe(true);
  });
});

describe("formatAdSpyDate", () => {
  it("strips the leading zero from single-digit days (matches verified Python)", () => {
    const d = new Date(Date.UTC(2018, 3, 8));
    expect(formatAdSpyDate(d)).toBe("8-Apr-2018");
  });

  it("does not strip zeros from two-digit days", () => {
    const d = new Date(Date.UTC(2018, 3, 28));
    expect(formatAdSpyDate(d)).toBe("28-Apr-2018");
  });
});

describe("ADSPY_ADS_PER_PAGE", () => {
  it("matches AdSpy's documented 10-ads-per-page response size", () => {
    expect(ADSPY_ADS_PER_PAGE).toBe(10);
  });
});
