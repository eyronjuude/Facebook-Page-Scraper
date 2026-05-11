import { describe, expect, it } from "vitest";
import { diagnoseZeroBrands, type PipelineStats } from "@/lib/queue/handlers";

const baseStats = (): PipelineStats => ({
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
});

/**
 * Regression coverage for the "search completed, zero brands" bug. Every
 * branch here corresponds to a specific failure mode the user reported.
 */
describe("diagnoseZeroBrands", () => {
  it("flags adspy_zero_ads when AdSpy returned nothing", () => {
    const r = diagnoseZeroBrands(baseStats());
    expect(r.reason).toBe("adspy_zero_ads");
  });

  it("flags no_page_ids_extracted when ads came back but no IDs parsed", () => {
    const r = diagnoseZeroBrands({
      ...baseStats(),
      totalAdsReturned: 10,
      candidatesExtracted: 0,
    });
    expect(r.reason).toBe("no_page_ids_extracted");
  });

  it("flags all_duplicates when every candidate was a repeat", () => {
    const r = diagnoseZeroBrands({
      ...baseStats(),
      totalAdsReturned: 30,
      candidatesExtracted: 5,
      duplicatesSkipped: 5,
    });
    expect(r.reason).toBe("all_duplicates");
  });

  it("flags all_enrichment_failed when every SC call errored", () => {
    const r = diagnoseZeroBrands({
      ...baseStats(),
      totalAdsReturned: 3,
      candidatesExtracted: 3,
      sentToScrapeCreators: 3,
      enrichmentFailed: 3,
    });
    expect(r.reason).toBe("all_enrichment_failed");
  });

  it("flags upsert_succeeded_as_updates when nothing was a fresh insert", () => {
    const r = diagnoseZeroBrands({
      ...baseStats(),
      totalAdsReturned: 3,
      candidatesExtracted: 3,
      sentToScrapeCreators: 3,
      enrichmentSucceeded: 3,
      brandsWritten: 0,
      brandsUpdated: 3,
    });
    expect(r.reason).toBe("upsert_succeeded_as_updates");
  });

  it("flags candidate_exceptions when the loop threw", () => {
    const r = diagnoseZeroBrands({
      ...baseStats(),
      totalAdsReturned: 3,
      candidatesExtracted: 3,
      candidateExceptions: 3,
    });
    expect(r.reason).toBe("candidate_exceptions");
  });
});
