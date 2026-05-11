import { describe, expect, it } from "vitest";
import { normalizeProfile, parseCreationDate } from "@/lib/sources/scrapecreators/normalize";

describe("parseCreationDate", () => {
  it('parses ScrapeCreators human-readable "November 25, 2022"', () => {
    expect(parseCreationDate("November 25, 2022")).toBe("2022-11-25");
  });

  it('parses month-year-only "November 2022"', () => {
    expect(parseCreationDate("November 2022")).toBe("2022-11-01");
  });

  it("parses ISO yyyy-MM-dd", () => {
    expect(parseCreationDate("2022-11-25")).toBe("2022-11-25");
  });

  it('parses short-month "Nov 25, 2022"', () => {
    expect(parseCreationDate("Nov 25, 2022")).toBe("2022-11-25");
  });

  it("returns null for blank/garbage", () => {
    expect(parseCreationDate(null)).toBeNull();
    expect(parseCreationDate("")).toBeNull();
    expect(parseCreationDate("not a date")).toBeNull();
  });
});

describe("normalizeProfile", () => {
  it("extracts canonical Meta Ad Library page id from adLibrary.pageId", () => {
    const out = normalizeProfile("100000000001", {
      success: true,
      name: "X",
      creationDate: "November 25, 2022",
      adLibrary: { pageId: 987654321 },
    });
    expect(out.metaPageId).toBe("100000000001");
    expect(out.metaAdLibraryPageId).toBe("987654321");
    expect(out.pageCreationDate).toBe("2022-11-25");
    expect(out.metaPageAgeDays).toBeGreaterThan(0);
  });

  it("returns metaAdLibraryPageId=null when the profile has no adLibrary block (page never advertised)", () => {
    const out = normalizeProfile("100000000001", {
      success: true,
      name: "X",
      creationDate: "November 25, 2022",
    });
    expect(out.metaAdLibraryPageId).toBeNull();
  });

  it("treats success=false as empty enrichment", () => {
    const out = normalizeProfile("123", { success: false });
    expect(out.metaAdLibraryPageId).toBeNull();
    expect(out.pageCreationDate).toBeNull();
    expect(out.pageName).toBeNull();
  });

  it("leaves activeAdsCount null — that's the phase-2 endpoint's job", () => {
    const out = normalizeProfile("123", { success: true, name: "X" });
    expect(out.activeAdsCount).toBeNull();
  });
});
