import { describe, expect, it } from "vitest";
import { adLibraryUrl, facebookPageUrl } from "@/lib/links";

describe("link helpers", () => {
  it("returns empty string for blank input", () => {
    expect(facebookPageUrl("")).toBe("");
    expect(adLibraryUrl("")).toBe("");
  });

  it("builds a facebook page URL from numeric id", () => {
    expect(facebookPageUrl("100000000001")).toBe("https://www.facebook.com/100000000001");
  });

  it("URL-encodes usernames containing spaces", () => {
    expect(facebookPageUrl("Some Brand")).toBe("https://www.facebook.com/Some%20Brand");
  });

  it("builds an Ad Library URL with the page id query param", () => {
    const url = adLibraryUrl("123");
    expect(url).toContain("https://www.facebook.com/ads/library/");
    expect(url).toContain("view_all_page_id=123");
    expect(url).toContain("active_status=active");
  });
});
